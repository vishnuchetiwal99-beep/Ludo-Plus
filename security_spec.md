# Ludo Plus — Online Multiplayer Security Spec

## Data Invariants
1. **Private Profiles**: `/users/{uid}` is readable and writable only by `uid` (no email or phone stored).
2. **Friendship ID Uniqueness & Immutability**: `/friendIds/{friendId}` matches `^LP-[A-Z0-9]{6}$`, cannot be overwritten by another user, and cannot be scraped via `list`.
3. **Friend List Isolation**: `/users/{uid}/friends/{friendUid}` belongs exclusively to `uid`. Users cannot add themselves as friends.
4. **Verified Room Invites**: `/invites/{inviteId}` requires `fromUid == request.auth.uid` and the referenced `/rooms/{roomCode}` must exist. Only recipient `toUid` can list their own invites or update invite `status`.
5. **Room Membership & Terminal Locking**: Only joined room members (`request.auth.uid in existing().playerUids`) can push moves during `playing`. Once `status == 'finished'`, no further updates are permitted.

## Dirty Dozen Adversarial Payloads (all must fail with PERMISSION_DENIED)
1. Unauthenticated read of `/rooms/ABC123`.
2. User A reading User B's `/users/{B}`.
3. Listing `/friendIds` to scrape all players.
4. Creating `/users/{A}` with shadow field `isAdmin: true`.
5. Updating `/users/{A}` to change immutable `friendId`.
6. Overwriting an existing `/friendIds/LP-AAAAAA` owned by another UID.
7. Adding self (`friendUid == uid`) to `/users/{uid}/friends/{uid}`.
8. Sending an invite in `/invites` with spoofed `fromUid`.
9. Sending an invite in `/invites` pointing to a nonexistent `roomCode`.
10. Joining a full room (`playerUids.size() >= maxPlayers`) or a room already in `playing`.
11. Non-member sending a move update to `/rooms/{roomCode}` while `playing`.
12. Updating a room whose `status` is already `'finished'`.
