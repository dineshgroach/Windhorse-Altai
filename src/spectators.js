import * as T from "three";
import { joint } from "./human.js";
import { upperArm, elbowToGrip } from "./mount.js";
import {
  G,
  V,
  oval,
  cyl,
  line,
  cord,
  box,
  cloth,
  bake,
  portrait,
  gold,
  hide,
  black,
  material,
} from "./models.js";
import { clamp, Y, path, L } from "./game.js";

const { sin, cos, PI } = Math;
const coats = [0x7f3528, 0x314e57, 0x865725, 0x264541, 0x4d3439, 0x8e6740];
const skin = [0xbd8057, 0xa86443, 0xd29266, 0xb6784e, 0xcf885e, 0x9e5f3f];
const waist = 0.962;

// Circumferences from the hem to the waist and from there over the rib cage.
// The asymmetric pleats ease out below the belt as the weight shifts.
function deel(group, tint, rows, phase) {
  const pts = [],
    idx = [],
    n = 28;
  for (const [row, [y, xr, zr, shift, pleat]] of rows.entries()) {
    for (let k = 0; k < n; k++) {
      const a = (k * 2 * PI) / n;
      const fold =
        pleat *
        (sin(7 * a + phase + y) + 0.45 * sin(11 * a - 0.26 * y + phase));
      pts.push([
        (xr + fold) * sin(a),
        y + 0.26 * fold,
        shift + (zr + fold) * cos(a),
      ]);
      const j = row * n + k,
        r = row * n + ((k + 1) % n);
      if (row) idx.push(j - n, r - n, j, r - n, r, j);
    }
  }
  cloth(group, tint, pts, idx);
}

function clothes(j) {
  const c = coats[j],
    trim = j % 2 ? 0xac8045 : 0xd0ab6f;
  const finish = (g) =>
    bake(g, (color, p) => {
      color.multiplyScalar(
        0.96 + 0.045 * cos(p.x * 61 + p.y * 5) + 0.05 * sin(p.y * 72),
      );
    }).geometry;
  const legs = G(),
    body = G(),
    sleeve = G();
  for (const d of [-1, 1]) {
    const boot = G(
      legs,
      d * (0.132 + 0.013 * cos(j)),
      0,
      d * 0.062 * cos(4 * j),
    );
    boot.rotation.y = d * 0.17;
    line(boot, 0x33241f, [0, 0.08, 0], [0, 0.53, -0.02], 0.058, 0.084, 10);
    oval(boot, black, 0, 0.056, 0.052, 0.075, 0.06, 0.135, 6);
    oval(boot, 0x41291e, 0, 0.079, 0.122, 0.066, 0.048, 0.084, 6);
    cyl(boot, hide, 0, 0.294, -0.009, 0.08, 0.076, 0.079);
    cyl(boot, trim, 0, 0.27, -0.009, 0.08, 0.079, 0.013);
  }
  deel(
    legs,
    c,
    [
      [0.335, 0.257, 0.18, 0.015, 0.012],
      [0.367, 0.254, 0.18, 0.015, 0.012],
      [0.64, 0.223, 0.15, 0.02, 0.01],
      [0.854, 0.202, 0.153, 0.004, 0.009],
      [0.95, 0.171, 0.126, 0, 0.004],
      [0.998, 0.166, 0.124, 0, 0.003],
    ],
    j,
  );
  cyl(legs, trim, 0, 0.36, 0, 0.261, 0.264, 0.026, 22).scale.z = 0.77;
  deel(
    body,
    c,
    [
      [-0.02, 0.17, 0.132, 0, 0.004],
      [0.076, 0.177, 0.135, 0, 0.003],
      [0.114, 0.186, 0.148, 0.006, 0.009],
      [0.258, 0.214, 0.148, 0.015, 0.005],
      [0.34, 0.224, 0.14, 0.007, 0.004],
      [0.425, 0.211, 0.109, 0, 0.004],
      [0.469, 0.122, 0.086, 0.004, 0.003],
      [0.49, 0.067, 0.065, 0.004, 0],
    ],
    j * 0.7,
  );
  cyl(
    body,
    j % 2 ? 0x855431 : 0x5c3322,
    0,
    0.038,
    0,
    0.188,
    0.187,
    0.094,
    16,
  ).scale.z = 0.8;
  for (const h of [0.013, 0.077])
    cyl(body, trim, 0, h, 0, 0.189, 0.189, 0.011, 16).scale.z = 0.8;
  box(body, gold, 0.015, 0.041, 0.151, 0.089, 0.059, 0.017);
  box(body, hide, 0.015, 0.041, 0.163, 0.063, 0.033, 0.01);
  cord(
    body,
    trim,
    [
      [-0.071, 0.461, 0.08],
      [-0.018, 0.4, 0.128],
      [0.092, 0.331, 0.136],
      [0.124, 0.239, 0.133],
      [0.121, 0.106, 0.124],
    ],
    0.008,
    10,
  );
  for (let k = 0; k < 4; k++)
    oval(body, gold, 0.102, 0.306 - 0.055 * k, 0.143, 0.012, 0.01, 0.011, 5);
  cyl(body, skin[j], 0, 0.489, 0.009, 0.067, 0.087, 0.154, 10);
  oval(body, j % 2 ? 0x634839 : 0x503422, 0, 0.464, 0, 0.16, 0.055, 0.124, 6);
  cyl(body, trim, 0, 0.485, 0.006, 0.107, 0.113, 0.013).scale.z = 0.86;
  oval(sleeve, c, 0, 0.022, 0, 0.094, 0.096, 0.093, 6);
  cyl(sleeve, c, 0, 0.16, 0, 0.074, 0.089, 0.285, 10);
  for (const h of [0.083, 0.215, 0.249])
    cyl(
      sleeve,
      c,
      0,
      h,
      0,
      0.089 - 0.045 * h,
      0.099 - 0.047 * h,
      0.036,
      10,
    ).rotation.z = 0.061;
  function forearm(d) {
    const group = G();
    oval(group, c, 0, 0, 0, 0.078, 0.078, 0.078, 6);
    cyl(group, c, 0, 0.123, 0, 0.056, 0.077, 0.255, 10);
    cyl(group, hide, 0, 0.219, 0, 0.061, 0.07, 0.082, 10);
    for (const h of [0.186, 0.246])
      cyl(
        group,
        trim,
        0,
        h,
        0,
        0.075 - h * 0.044,
        0.075 - h * 0.044,
        0.011,
        10,
      );
    const hand = G(group, 0, elbowToGrip - 0.041, 0);
    hand.rotation.z = d * 0.053;
    oval(hand, skin[j], 0, 0.031, 0, 0.044, 0.061, 0.026, 6);
    for (let k = 0; k < 4; k++) {
      const x = d * (k - 1.5) * 0.019;
      line(
        hand,
        skin[j],
        [x, 0.057, 0],
        [x * 1.31, 0.129 - 0.006 * (k - 1) ** 2, 0.023],
        0.012,
        0.008,
        5,
      );
    }
    line(
      hand,
      skin[j],
      [-d * 0.027, 0.02, 0],
      [-d * 0.059, 0.069, 0.017],
      0.016,
      0.011,
      6,
    );
    return finish(group);
  }
  function head(near) {
    const group = G();
    if (near) portrait(group, j, false);
    else {
      oval(group, skin[j], 0, -0.01, 0.004, 0.105, 0.142, 0.119, 6);
      oval(group, black, 0, 0.028, -0.044, 0.112, 0.126, 0.088, 6);
      line(group, 0x412a27, [-0.061, 0, 0.1], [0.061, 0, 0.1], 0.009, 0.009, 5);
    }
    if (j % 2)
      for (let d of [-1, 1]) {
        line(
          group,
          black,
          [d * 0.094, 0, -0.023],
          [d * 0.117, -0.226, 0.071],
          0.024,
          0.014,
          7,
        );
        cyl(group, gold, d * 0.116, -0.214, 0.069, 0.018, 0.018, 0.028, 7);
      }
    if (j === 0 || j === 4) {
      oval(group, black, 0, 0.077, -0.038, 0.124, 0.104, 0.137, 7);
      oval(group, black, 0, 0.123, -0.13, 0.069, 0.075, 0.066, 6);
      if (j === 4)
        cord(
          group,
          trim,
          [
            [-0.112, 0.09, 0.044],
            [0, 0.119, 0.103],
            [0.112, 0.09, 0.044],
          ],
          0.013,
          10,
        );
      return finish(group);
    }
    if (j === 1) cyl(group, c, 0, 0.191, 0, 0.049, 0.151, 0.23, 10);
    else oval(group, c, 0, 0.129, 0, 0.138, 0.112 + 0.013 * (j % 3), 0.143, 6);
    cyl(
      group,
      j % 2 ? 0x452b22 : 0x947353,
      0,
      0.097,
      0,
      0.142,
      0.149,
      0.07,
      14,
    );
    cyl(group, trim, 0, 0.134, 0, 0.144, 0.144, 0.014, 14);
    cyl(group, gold, 0, 0.246 + 0.013 * (j % 3), 0, 0.015, 0.041, 0.042, 9);
    if (j === 2 || j === 5)
      line(
        group,
        0x993022,
        [0, 0.245, 0],
        [0.121, 0.215, -0.23],
        0.024,
        0.045,
        8,
      );
    return finish(group);
  }
  return {
    legs: finish(legs),
    body: finish(body),
    head: head(true),
    distant: head(false),
    upper: finish(sleeve),
    left: forearm(-1),
    right: forearm(1),
  };
}

// The roots never rock. The chest pivots above the hips, the neck tracks
// the passing rider, and each forearm inherits a fixed-length upper arm.
export function spectators(scene, random) {
  const styles = coats.map((_, i) => clothes(i));
  const people = [],
    up = V(0, 1, 0),
    axis = V(),
    inverse = new T.Quaternion();
  function add(side, s, x) {
    const j = Math.floor(random() * styles.length);
    const hat = styles[(j + Math.floor(Math.abs(s * 3.04))) % styles.length];
    const style = { ...styles[j], head: hat.head, distant: hat.distant };
    const root = G(null, path(s) + x, Y(x, s) - 0.018, -s);
    const forward =
      s > L + 53 ? -side * 0.27 : -side * (0.98 + random() * 0.59);
    root.rotation.y = forward;
    root.scale.setScalar(0.833 + random() * 0.237);
    root.scale.x *= 1 + 0.144 * sin(s * 15.8);
    root.scale.z *= 1 + 0.124 * cos(s * 1.38);
    const body = joint(root, "spine", 0, waist, 0),
      neck = joint(body, "neck", 0, 0.495, 0.008),
      head = joint(neck, "head", 0, 0.147, 0.011);
    const arms = [-1, 1].map((d) => {
      const shoulder = joint(body, "shoulder", d * 0.193, 0.388, 0.008);
      const elbow = joint(shoulder, "elbow", 0, upperArm, 0);
      return { d, shoulder, elbow };
    });
    const phase = random() * 9;
    people.push({
      s,
      style,
      root,
      forward,
      body,
      neck,
      head,
      arms,
      phase,
      gesture: Math.floor(phase) % 4,
    });
  }
  const batches = new Map();
  function pack(g, bone) {
    let mesh = batches.get(g);
    if (!mesh) {
      const n = people.filter((person) =>
        Object.values(person.style).includes(g),
      ).length;
      mesh = new T.InstancedMesh(g, material, 2 * n);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.count = 0;
      scene.add(mesh);
      batches.set(g, mesh);
    }
    mesh.setMatrixAt(mesh.count++, bone.matrixWorld);
  }
  function update(s, t, lite) {
    for (const mesh of batches.values()) mesh.count = 0;
    const viewerX = path(s);
    for (const p of people) {
      const dz = p.s - s;
      if (dz < -8 || dz > (lite ? 164 : 230)) continue;
      const { style, root, forward, body, neck, head, arms, phase, gesture } =
        p;
      const beat = t * (4.45 + 0.84 * sin(phase * 4)) + phase;
      const turn = clamp(
        Math.atan2(viewerX - root.position.x, dz) - forward,
        -0.8,
        0.8,
      );
      body.rotation.set(
        0.032 + 0.03 * cos(beat),
        turn * 0.29,
        0.031 * sin(beat * 0.71),
      );
      neck.rotation.set(
        -0.089 + 0.054 * sin(beat + 0.28),
        turn * 0.65,
        0.037 * cos(beat * 0.6),
      );
      for (const { d, shoulder, elbow } of arms) {
        const wave = sin(beat + d * 0.67);
        const lowered = gesture === 3 || (gesture === 1 && d * sin(phase) > 0);
        if (gesture === 0) {
          // Bring both palms together on the same beat at chest height.
          axis.set(0.29 * d, -0.64, 0.718);
        } else if (lowered) {
          axis.set(d * 0.28, -0.9, 0.18);
        } else {
          axis.set(
            d * (0.64 + 0.12 * wave),
            0.53 + 0.31 * wave,
            0.47 + 0.18 * cos(beat),
          );
        }
        shoulder.quaternion.setFromUnitVectors(up, axis.normalize());
        if (gesture === 0) {
          const reach = 0.45 + 0.24 * sin(beat * 1.66);
          axis.set(
            -d * reach,
            0.37,
            Math.sqrt(1 - reach * reach - 0.37 * 0.37),
          );
        } else if (lowered) {
          axis.set(-d * 0.26, -0.46, 0.84);
        } else {
          axis.set(
            d * (0.42 * cos(beat + d * 0.47) - 0.13),
            0.86,
            0.225 + 0.13 * wave,
          );
        }
        elbow.quaternion.setFromUnitVectors(up, axis.normalize());
        elbow.quaternion.premultiply(
          inverse.copy(shoulder.quaternion).invert(),
        );
      }
      body.rotation.z += 0.046 * sin(phase + t * 1.47);
      body.rotation.x += 0.075 * Math.max(0, sin(t * 1.78 + phase));
      head.rotation.x = 0.07 * cos(beat * 0.62 + phase);
      root.updateMatrixWorld(true);
      pack(style.legs, root);
      pack(style.body, body);
      pack(dz < (lite ? 12 : 21) ? style.head : style.distant, head);
      for (const { d, shoulder, elbow } of arms) {
        pack(style.upper, shoulder);
        pack(d < 0 ? style.left : style.right, elbow);
      }
    }
    for (const mesh of batches.values()) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
  }
  return { add, update };
}
