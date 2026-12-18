# Night Desk

A Shawarma Kiosk-style horror game set in a hotel. You're the night
worker: guests check in, you do jobs around the hotel, and not everyone
is a monster — you have to find the monster hiding among the normal
guests.

**Phase 3 — harder nights:** Night 1 is the intro. Beat a night to
unlock the next (Night 2, 3, and beyond; progress, money and upgrades
save in your browser). Later monsters are much harder to spot — one
subtle wrong detail on the ID, one odd answer, one behaviour tell, a
faint shadow on one camera feed — and normal guests can have one
odd-but-innocent trait, so one clue is never proof: look for 2+ clues
across answers, ID, behaviour and cameras. From Night 3 two monsters
check in (the night report tells you how many to expect), and every
third night a boss monster tries its luck. Between nights, spend tips
on upgrades (better cameras, flashlight, comfy shoes, tip jar).
Weird things happen between guests: lights flicker, the elevator opens
empty, a phone rings in an empty room…

**Phase 2 — Night 1 (playable start to finish):** you work the desk
from 10 PM to 6 AM in a grand first-person hotel (big lobby, front desk
with a working bell and security monitor, working wall clock, key rack,
chandeliers, balcony, columns, seating, fireplaces, luggage cart,
hallway, six guest rooms 101–106, elevator). Six cartoon guests arrive
one at a time and ring the bell. Exactly one is a monster in disguise —
and which guest it is changes every night.

## How to play
- **Question every guest.** Tap a guest at the desk (or press E) to talk:
  ask their name, why they're here, and to see their **ID**. The
  monster's answers are odd, and its ID photo and details don't match.
- **Check the security cameras** (monitor on the desk, or the button in
  the conversation): lobby, entrance and hallway feeds. On camera, the
  monster shows its true shadowy form with glowing eyes.
- **Decide:** 🔑 *Give key* checks a guest in (they walk to their room
  and tip you) — but give the monster a key and the night ends badly.
  🚪 *Turn away* sends a guest back out: turning the monster away earns
  a bonus, turning away a real guest costs you.
- **Do jobs between guests** for tips: room service, cleaning a messy
  room, lost & found, and fixing the flickering hallway lamp. Follow
  the glowing marker and the objective line — and when the bell rings,
  a new guest is waiting at the desk.
- **Survive until 6 AM** with the monster kept out to win. The HUD clock
  and the lobby wall clock agree; jobs and guests move the night along.

## Controls
- Phone (landscape): virtual joystick to walk, drag to look around,
  tap guests, doors, the desk bell and the camera monitor to use them.
- Computer: WASD / arrow keys to walk, mouse drag to look,
  click or press **E** to interact, **Esc** closes panels.
- 🔊 button (top right) mutes the sound. All sound is WebAudio —
  bell, doors, footsteps, chimes, camera blips, ambient hotel hum.

## Tech
Vite + TypeScript + Three.js. Home/loading art generated with AI.
Furniture: Kenney Furniture Kit (CC0, kenney.nl) in
`public/assets/kenney/furniture-kit/` with its LICENSE.txt, scaled to
real-world sizes and recoloured in code. Everything else — walls,
desk, bell, clock, curtains, chandeliers, plants, luggage, the guest
characters, portraits, markers, lighting and all textures — is built
procedurally in code. Security-camera feeds render the real 3D scene
from the corner cameras; only the selected feed is drawn.
