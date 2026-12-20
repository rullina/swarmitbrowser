"use strict";
// One request in flight. A mutation during a read schedules one fresh snapshot.
function coalescedRefresh(read, apply, fail) {
  let active = null, again = false;
  return function refresh(force = false) {
    if (active) {
      if (force) again = true;
      return active;
    }
    active = (async () => {
      do {
        again = false;
        try {
          const snapshot = await read();
          if (!again) apply(snapshot,force);
        } catch (err) {
          if (!again) fail(err);
        }
        force = true;
      } while (again);
    })().finally(() => {active = null;});
    return active;
  };
}
