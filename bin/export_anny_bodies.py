#!/usr/bin/env python3
"""Fit an Anny body to every KnitForge size and gender and write preview meshes.

Vertices are centimetres, Y up, +Z in front. One shared face list and a
torso/arm region mask go with the per-body vertex files.
"""

import json
import sys
from pathlib import Path

import numpy as np
import torch
import anny

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "bodies"

SIZES = {
    "0-3m": (0.03, 60, 36),
    "3-6m": (0.05, 66, 38),
    "6-12m": (0.08, 74, 41),
    "1y": (0.11, 80, 43),
    "2y": (0.15, 88, 46),
    "3y": (0.18, 96, 48),
    "4y": (0.21, 104, 50),
    "5y": (0.24, 110, 52),
    "6y": (0.28, 116, 54),
    "7y": (0.31, 122, 56),
    "8y": (0.34, 128, 58),
    "9y": (0.37, 133, 60),
    "10y": (0.40, 138, 62),
    "11y": (0.43, 144, 64),
    "12y": (0.47, 150, 67),
    "13y": (0.51, 156, 70),
    "14y": (0.55, 162, 73),
    "XS": (0.60, 158, 76),
    "S": (0.64, 164, 86),
    "M": (0.67, 170, 96),
    "L": (0.69, 176, 106),
    "XL": (0.71, 180, 116),
    "2XL": (0.72, 180, 126),
    "3XL": (0.73, 178, 136),
    "4XL": (0.74, 176, 146),
    "5XL": (0.75, 174, 156),
}

FORMS = {
    "female": (0.0, 0.32),
    "male": (1.0, 0.58),
    "unisex": (0.5, 0.45),
}


def hull_perim(pts):
    pts = np.unique(np.round(pts, 4), axis=0)
    if len(pts) < 8:
        return None
    pts = pts[np.lexsort((pts[:, 1], pts[:, 0]))]

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower = []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(tuple(p))
    upper = []
    for p in pts[::-1]:
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(tuple(p))
    ring = np.array(lower[:-1] + upper[:-1], dtype=np.float64)
    if len(ring) < 3:
        return None
    nxt = np.vstack([ring[1:], ring[:1]])
    return float(np.hypot(*(nxt - ring).T).sum() * 100)


def regions_of(model):
    labels = list(model.bone_labels)
    idx = model.vertex_bone_indices.detach().cpu().numpy()
    weights = model.vertex_bone_weights.detach().cpu().numpy()
    primary = idx[np.arange(len(idx)), np.argmax(weights, axis=1)]
    arm = ("upperarm", "lowerarm")
    out = np.zeros(len(primary), dtype=np.uint8)
    for v, bone in enumerate(primary):
        name = labels[int(bone)].lower()
        side = 1 if name.endswith(".l") else 2 if name.endswith(".r") else 0
        if side and any(k in name for k in arm):
            out[v] = side
        elif any(k in name for k in ("head", "jaw", "eye", "tongue", "thigh", "shin", "foot", "toe", "leg", "wrist", "hand", "finger", "thumb", "metacarpal")):
            out[v] = 3
        else:
            out[v] = 0
    return out


def measure(vertices, torso_mask):
    z0 = float(vertices[:, 2].min())
    z1 = float(vertices[:, 2].max())
    span = z1 - z0
    torso = vertices[torso_mask]
    best = 0.0
    for frac in np.linspace(0.58, 0.80, 12):
        band = torso[(torso[:, 2] >= z0 + span * frac) & (torso[:, 2] <= z0 + span * (frac + 0.035))]
        girth = hull_perim(band[:, :2]) if len(band) else None
        if girth and girth > best:
            best = girth
    return (z1 - z0) * 100, best


def generate(model, pose, age, gender, height, weight, muscle):
    kw = {key: 0.5 for key in model.phenotype_labels}
    kw.update(age=float(age), gender=float(gender), height=float(height), weight=float(weight), muscle=float(muscle), proportions=0.5)
    out = model(pose_parameters=pose, phenotype_kwargs=kw)
    verts = out["vertices"].squeeze(0).detach().cpu().numpy()
    heads = out["bone_poses"].squeeze(0)[:, :3, 3].detach().cpu().numpy()
    return verts, heads


def fit(model, pose, torso_mask, age, gender, muscle, target_height, target_chest):
    best = None
    for height in (0.12, 0.28, 0.42, 0.55, 0.7, 0.85):
        for weight in (0.18, 0.34, 0.5, 0.66, 0.82):
            verts, heads = generate(model, pose, age, gender, height, weight, muscle)
            stature, chest = measure(verts, torso_mask)
            if chest <= 1:
                continue
            score = abs(chest - target_chest) / target_chest * 2 + abs(stature - target_height) / target_height
            if best is None or score < best[0]:
                best = (score, height, weight, stature, chest, verts, heads)
    height = best[1]
    weight = best[2]
    for _ in range(4):
        verts, heads = generate(model, pose, age, gender, height, weight, muscle)
        stature, chest = measure(verts, torso_mask)
        height = float(np.clip(height + (target_height - stature) / 280, 0.05, 0.95))
        weight = float(np.clip(weight + (target_chest - chest) / 160, 0.05, 0.95))
        score = abs(chest - target_chest) / target_chest * 2 + abs(stature - target_height) / target_height
        if score < best[0]:
            best = (score, height, weight, stature, chest, verts, heads)
    return best


def convert(points, scale):
    pts = np.asarray(points, dtype=np.float64)
    single = pts.ndim == 1
    if single:
        pts = pts.reshape(1, 3)
    out = np.empty_like(pts)
    out[:, 0] = pts[:, 0] * scale * 100
    out[:, 1] = pts[:, 2] * 100
    out[:, 2] = -pts[:, 1] * scale * 100
    return out[0] if single else out


def refresh_regions():
    model = anny.Anny(local_changes="default").to(dtype=torch.float32)
    region = regions_of(model)
    (OUT / "regions.u8").write_bytes(region.tobytes())
    print("regions", {int(i): int((region == i).sum()) for i in range(4)})


def refresh_landmarks():
    """Rewrite landmark positions in the existing manifest from posed bone heads."""
    manifest = json.loads((OUT / "manifest.json").read_text())
    model = anny.Anny(local_changes="default").to(dtype=torch.float32)
    pose = torch.eye(4)[None, None].repeat(1, model.bone_count, 1, 1)
    labels = list(model.bone_labels)
    torso = regions_of(model) == 0
    names = {
        "shoulderL": "upperarm01.L",
        "shoulderR": "upperarm01.R",
        "elbowL": "lowerarm01.L",
        "elbowR": "lowerarm01.R",
        "wristL": "wrist.L",
        "wristR": "wrist.R",
        "neck": "neck01",
    }
    for key, body in manifest["bodies"].items():
        ph = body["phenotype"]
        verts, heads = generate(model, pose, ph["age"], ph["gender"], ph["height"], ph["weight"], ph["muscle"])
        _, chest = measure(verts, torso)
        scale = float(body["chest"] / max(chest, 1))
        preview = convert(verts, scale)
        def bone(name):
            point = heads[labels.index(name)]
            return [round(float(n), 2) for n in convert(point, scale)]
        body["landmarks"] = {slot: bone(name) for slot, name in names.items()}
        neck_y = body["landmarks"]["neck"][1]
        if not (preview[:, 1].min() - 5 <= neck_y <= preview[:, 1].max() + 5):
            raise SystemExit(f"{key} neck {neck_y} is outside the body {preview[:, 1].min():.1f}..{preview[:, 1].max():.1f}")
        print(f"{key:16} neck {neck_y:7.1f} shoulder {body['landmarks']['shoulderL'][1]:7.1f} mesh {preview[:, 1].min():6.1f}..{preview[:, 1].max():6.1f}")
    (OUT / "manifest.json").write_text(json.dumps(manifest))
    print(f"updated landmarks for {len(manifest['bodies'])} bodies")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    model = anny.Anny(local_changes="default").to(dtype=torch.float32)
    pose = torch.eye(4)[None, None].repeat(1, model.bone_count, 1, 1)
    labels = list(model.bone_labels)
    faces = model.faces.detach().cpu().numpy().astype(np.uint16)
    region = regions_of(model)
    torso = region == 0
    (OUT / "faces.u16").write_bytes(faces.tobytes())
    (OUT / "regions.u8").write_bytes(region.tobytes())
    bodies = {}
    for code, (age, stature, chest) in SIZES.items():
        for form, (gender, muscle) in FORMS.items():
            if form != "unisex" and age < 0.2:
                gender = 0.5 + (gender - 0.5) * 0.35
            score, height, weight, got_h, got_c, verts, heads = fit(
                model, pose, torso, age, gender, muscle, stature, chest
            )
            scale = float(np.clip(chest / max(got_c, 1), 0.82, 1.35))
            preview = convert(verts, scale).astype(np.float32)
            folder = OUT / form
            folder.mkdir(parents=True, exist_ok=True)
            file_name = f"{form}/{code}.f32"
            (OUT / file_name).write_bytes(preview.tobytes())

            def bone(name):
                point = heads[labels.index(name)]
                return [round(n, 2) for n in convert(point, scale)]

            bodies[f"{form}/{code}"] = {
                "file": file_name,
                "stature": round(got_h, 1),
                "chest": round(got_c * scale, 1),
                "phenotype": {
                    "age": age,
                    "gender": round(float(gender), 3),
                    "height": round(height, 3),
                    "weight": round(weight, 3),
                    "muscle": muscle,
                },
                "landmarks": {
                    "shoulderL": bone("upperarm01.L"),
                    "shoulderR": bone("upperarm01.R"),
                    "elbowL": bone("lowerarm01.L"),
                    "elbowR": bone("lowerarm01.R"),
                    "wristL": bone("wrist.L"),
                    "wristR": bone("wrist.R"),
                    "neck": bone("neck01"),
                },
            }
            print(f"{form:7} {code:6} stature {got_h:6.1f} chest {got_c * scale:6.1f} target {chest:6.1f} scale {scale:.2f}")
    manifest = {
        "vertexCount": int(preview.shape[0]),
        "faces": "faces.u16",
        "regions": "regions.u8",
        "bodies": bodies,
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest))
    print(f"wrote {len(bodies)} bodies")


if __name__ == "__main__":
    if "--landmarks" in sys.argv:
        refresh_landmarks()
    elif "--regions" in sys.argv:
        refresh_regions()
    else:
        main()
