import { RailPath } from "../core/network.js";

const TOP_SPEED = 260; // mm/s at full throttle

// Owns trains, throttles, turnouts, station stops and collision protection.
export function createOperations(ctx, network) {
  const switches = new Map();
  const trains = [];
  const ops = {
    trains, switches,
    setTurnout(pieceIndex, route) { switches.set(pieceIndex, route); },
    add(spec, consist) {
      const piece = network.chains[spec.at.chain][spec.at.piece];
      const edge = piece.edges.find(item => item.route === spec.at.route);
      const train = {
        id: spec.id, spec, consist, path: new RailPath(network, edge, edge.length / 2, spec.direction, switches),
        throttle: spec.speed, speed: 0, odometer: 0, parked: Boolean(spec.parked),
      };
      train.path.move(0, consist.length);
      trains.push(train);
      return train;
    },
    remove(train) { trains.splice(trains.indexOf(train), 1); },
    update(dt) {
      for (const train of trains) {
        if (!train.parked) {
          train.speed += (train.throttle * TOP_SPEED - train.speed) * Math.min(1, dt);
          const moved = train.path.move(train.speed * dt, train.consist.length);
          train.odometer += moved;
        }
        poseTrain(train);
      }
    },
  };
  return ops;
}

const RAD = Math.PI / 180;
function poseTrain(train) {
  let behind = 0;
  for (const car of train.consist.cars) {
    const middle = behind + car.length / 2;
    const a = train.path.at(middle - car.bogieOffset), b = train.path.at(middle + car.bogieOffset);
    const { object } = car;
    object.position.set((a.x + b.x) / 2, (a.z + b.z) / 2, -(a.y + b.y) / 2);
    object.rotation.order = "YZX";
    object.rotation.set(-((a.cant + b.cant) / 2) * RAD, Math.atan2(a.y - b.y, a.x - b.x), Math.atan2(a.z - b.z, Math.hypot(a.x - b.x, a.y - b.y)));
    behind += car.length;
  }
}
