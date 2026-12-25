// Floor-standing objects are part of the layout. Their rectangular plinths stay in the
// collision and lighting fields. The mesher replaces them with their detailed assemblies.
// a,b are the first and last covered cells, front is a unit vector pointing into the room.
export function piece(c, name, a, b, front, y, h, floor) {
  const x = Math.min(a[0], b[0]), z = Math.min(a[1], b[1]);
  const w = Math.abs(b[0] - a[0]) + 1, d = Math.abs(b[1] - a[1]) + 1;
  c.props.push({ name, x: x + c.gx0, z: z + c.gz0, w, d, yaw: Math.atan2(front[0], front[1]), y, h, floor });
}
