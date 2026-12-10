# 10: Continue an opened online Scenario offline

**What to build:** Players can keep playing an already opened online BCS Scenario after losing connectivity, without silently synchronizing it to an online save or JSON copy.

**Blocked by:** 09: Save private online BCS Scenarios.

**Status:** ready-for-agent

- [ ] With the necessary Module content available, an online Scenario opened before disconnection remains playable offline and retains its complete play state.
- [ ] JSON export remains available offline as an independent copy; the player is clearly told that updating an online save requires reconnection.
- [ ] Reconnection does not silently synchronize copies; an explicit online save follows the normal update and conflict rules.
- [ ] Tests cover disconnection, offline play and export, reconnection, and the absence of implicit synchronization.
