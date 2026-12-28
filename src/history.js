// Bounded in-memory snapshots. Derived orders and network responses are not edits.
window.TravelHistory = {
  create(limit) {
    const stack = [];
    let cursor = -1;
    return {
      push(state) {
        const { places, itineraryPlan, tripStart, tripEnd, routeGenerated, settings } = state;
        const data = JSON.stringify({ places, itineraryPlan, tripStart, tripEnd, routeGenerated, settings });
        if (data === stack[cursor]) return;
        stack.splice(cursor + 1);
        stack.push(data);
        if (stack.length > limit) stack.shift();
        cursor = stack.length - 1;
      },
      can(delta) { return cursor + delta >= 0 && cursor + delta < stack.length; },
      move(delta) {
        if (!this.can(delta)) return null;
        cursor += delta;
        return JSON.parse(stack[cursor]);
      }
    };
  }
};
