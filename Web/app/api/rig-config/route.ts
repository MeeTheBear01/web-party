import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const CONFIG_PATH = path.resolve(
  process.cwd(),
  "..",
  "assets",
  "character",
  "custom_rig_points.json"
);

export async function GET() {
  try {
    if (!fs.existsSync(CONFIG_PATH)) {
      return NextResponse.json({ exists: false, joints: {} });
    }
    const raw = fs.readFileSync(CONFIG_PATH, "utf-8");
    return NextResponse.json({ exists: true, ...JSON.parse(raw) });
  } catch (err) {
    return NextResponse.json(
      { error: String(err) },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const dir = path.dirname(CONFIG_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const payload = {
      savedAt: new Date().toISOString(),
      note: "Coordinates in Blender Z-up space (x=right, y=-forward_gltf, z=up)",
      joints: body.joints ?? {},
      customPoints: body.customPoints ?? [],
    };
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(payload, null, 2), "utf-8");
    return NextResponse.json({ ok: true, path: CONFIG_PATH, payload });
  } catch (err) {
    return NextResponse.json(
      { error: String(err) },
      { status: 500 }
    );
  }
}
