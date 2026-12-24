# Crime or Die: the screen and the phone (chunk 6)

What is at the top of the screen while you play, and the phone with its apps (rows 278, 279, 281 to 283). The look is
that of the drawings: [driving](mockups/screen-hud-driving.webp) and [the phone](mockups/screen-phone.webp).

## Slices

| #   | Slice             | What you get                                                                                     | State |
| --- | ----------------- | ------------------------------------------------------------------------------------------------ | ----- |
| 6A  | Top of the screen | Cash, health, the minimap, the clock and the police lights                                       | Built |
| 6B  | The phone         | Tap the clock. Team, chat and settings. The old "Menu" is gone                                   | Built |
| 6C  | Cheats            | Teleport with a search, health, armour and every weapon. The old "Go to" is gone                 | Built |
| 6D  | More cheats       | Cash, the time, the weather, and a car out of thin air. These need the owner's device            | Built |
| 6E  | Navigate          | The way along the streets to a place, a point of your own, or a friend who moves (rows 281, 282) | Next  |
| 6F  | Transit           | What to take and where to walk, to the same places. For a friend: to the area they are in        | Later |

## The top of the screen

| Part          | What it does                                                                                               |
| ------------- | ---------------------------------------------------------------------------------------------------------- |
| Cash          | What you have on you. What is in the bank, and the quota, come when they work                              |
| Health        | Blue armour over red health, as in [weapons.md](weapons.md)                                                |
| Under it      | How fast you drive, in what, and how whole it is. Or the tram you are in, and the next stop                |
| Minimap       | North is up. Streets, water, parks, bridges and highways on legs. 230 m wide on foot, up to 520 m in a car |
| Friends       | A dot in their own colour. Out of sight they stay at the edge, on their side. A red cross needs help       |
| Clock         | Shaped like a phone. It says how late it is in the city, and opens the phone (row 139)                     |
| Police lights | Five, and all dark until there are police (row 79)                                                         |

- **The minimap** is drawn from the city itself, in squares of 512 metres that stay (`draw/minimap.ts`). It makes one
  square at most in a picture, so a phone does not wait for it. It draws itself 11 times a second, apart from the rest
  of the controls.

## The phone

| App      | What is in it                                                           | Who has it                  |
| -------- | ----------------------------------------------------------------------- | --------------------------- |
| Team     | Everybody in the city, in their own colour, and who is away             | Everybody                   |
| Chat     | The chat of the room. The round button for it is still there too        | Everybody                   |
| Settings | Flashes on or off, friendly fire, "End this round" and "Leave the city" | The owner changes the rules |
| Cheats   | See below                                                               | Previews and `next dev`     |

- **To open it:** tap the clock, or Tab on a keyboard. Escape goes one step back.
- **The city goes on** while you look at it. You stand still, and a car rolls out.
- **A new app** is one entry in a list: an id, a name, a colour, a picture and a screen. For a room that is
  `roomApps` in `room/apps.tsx`. The tiles make room by themselves.
- **Flashes** is for this device, and it stays. Who told their device that they want less movement has it off.

## Cheats

Only in PR previews and `next dev`. The app is a piece of code of its own that a release does not have:
`scripts/check-test-tools.mjs` looks for it after every build.

- **Teleport** has all malls, hotels, shops, stops and buyers: the one list of `play/places.ts` that Navigate and
  Transit will use too (row 283). The search looks at the name, at what a shop is, and at its group: "gun" also finds
  gun shops with another name.
- **Health, armour and weapons** are for you alone: your own device keeps count of those.
- **Cash, the time, the weather and a car** go through the owner's device, because everybody has to agree on them. The
  chat says who asked. They are host tools (`tools/host.ts`), as in Mine or Die. A new one is a case there, and an entry
  in `tools/page.ts` and in the app.
- **The time** only puts the clock ahead. Trams and traffic go on as they were. A save keeps the clock and the weather,
  and a release puts them back.
- **Speed and ping** opens the shared panel of the test tools, with a frame counter and a speed recorder.
