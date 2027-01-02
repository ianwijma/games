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
| 6E  | Navigate          | The way along the streets to a place, a point of your own, or a friend who moves (rows 281, 282) | Built |
| 6F  | Transit           | What to take and where to walk, to the same places. For a friend: to the area they are in        | Built |
| 6G  | The action wheel  | Everything you can do where you are, on one wheel with fixed places (rows 339 to 341, 345)       | Built |

## The top of the screen

| Part          | What it does                                                                                               |
| ------------- | ---------------------------------------------------------------------------------------------------------- |
| Cash          | What you have on you. What is in the bank, and the quota, come when they work                              |
| Health        | Blue armour over red health, as in [weapons.md](weapons.md)                                                |
| Under it      | How fast you drive, in what, and how whole it is. Or the tram you are in, and the next stop                |
| Minimap       | North is up. Streets, water, parks, bridges and highways on legs. 230 m wide on foot, up to 520 m in a car |
| Friends       | A person in their own colour, an icon nobody else has. Also at the edge. Red with a cross: they need help  |
| Bags          | A yellow bag for every bag with cash close by, and the closest one at the edge. On the big map all of them |
| Clock         | Shaped like a phone. It says how late it is in the city, and opens the phone (row 139)                     |
| Police lights | Five, and all dark until there are police (row 79)                                                         |

- **The minimap** is drawn from the city itself, in squares that stay (`draw/squares.ts`). It makes one square at most in
  a picture, so a phone does not wait for it. It draws itself 11 times a second, apart from the rest of the controls.

## The action wheel

On a phone one button does everything besides walking, driving and hitting. What is where is in the
[README](README.md#controls). Who has keys sees buttons with words instead, and Q for the weapons.

| Thumb                                   | What happens                                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A short tap                             | What the picture on the button shows, and what it says above it. With nothing to do it opens the wheel |
| Hold it, let go                         | The wheel stays, and you tap what you want. The button or the middle closes it                         |
| Flick it some way                       | That action at once, without looking: the direction counts, not how far                                |
| Hold it, slide onto a picture           | That action when you let go. Back to the middle: nothing                                               |
| Rest on a place with a wheel of its own | That wheel comes up under your thumb: the weapons, or two trains at one platform                       |

- **Rare things never happen by a tap** (`rare` in `play/actionpart.ts`): dropping your bag, taking the cash of a friend, the
  trailer, and jumping out of a car that drives.
- **Both thumbs** (row 345). The first finger on the city steers, and one that comes later beside it does nothing. So a
  thumb that misses a button does not stop you. Two that come down together, within a quarter of a second, zoom
  (`designer/pad.ts`).
- **Safari**, as far as we can tell, ends the touch of both thumbs when one stays down on a button, and gives no click for
  a tap while another finger is down. So `mappad.tsx` stops the touch for everything the right thumb uses, and letting go is
  enough (`tapped` in `wheel.tsx`). Nobody checked this on a real iPhone yet.
- **On a phone that stands up** the wheel lies to the right of the middle, away from the thumb that steers.
- **How:** `play/actions.ts` lists what is possible, `designer/flick.ts` says what a thumb means, and
  `designer/actionwheel.tsx` draws it. A new action is one line in the list, a function with its place and the name of its picture:
  `play/actionpart.ts`. The order of the list says what a tap does, and which of them gets a key that more of them want.

## What is for sale

At a till, a counter or a stall every button says three things: what it is, what it does for you now, and what it costs
(row 355).

- **For you, now:** "+20 health", "+12 bullets. You have 8", "Your vest is whole", "The police forget your Merrow". It is
  grey when it would do nothing for you.
- **Food** always gives health, and the more it costs the more it gives. A [drink](weapons.md) also makes you sway.
- **Clothes** are a top or pants. First you pick one of twelve colours, and only then you pay (feedback 270, question 240). The first
  one is what you had on when you began. No colour is the dark blue of the police. See `shops/wear.ts` and `designer/shades.tsx`.
- **"Only for fun"** stands under what does nothing.
- **How:** `shops/uses.ts` has the words, and `designer/goods.tsx` draws them. An odd thing gets its effect in
  `shops/odds.ts`, never in the lists: those also decide which shops a mall has, so a map would change.

## The phone

| App      | What is in it                                                           | Who has it                  |
| -------- | ----------------------------------------------------------------------- | --------------------------- |
| Map      | The whole city: see below                                               | Everybody                   |
| Navigate | The way along the streets to a place, a friend or a spot: see below     | Everybody                   |
| Transit  | What to take to the same places, and where to get off: see below        | Everybody                   |
| Stats    | All you did, and your last 20 lives: see below                          | Everybody                   |
| Team     | Everybody in the city, in their own colour, and who is away             | Everybody                   |
| Chat     | The chat of the room. It has no button of its own any more              | Everybody                   |
| Radio    | All the stations, wherever you are: see [the radio](sound.md#the-radio) | Everybody                   |
| Settings | Sound and how loud, flashes, friendly fire, and "End this round"        | The owner changes the rules |
| Feedback | Tell us about a bug or an idea: see [feedback](../feedback.md)          | When it can be sent         |
| Cheats   | See below                                                               | Previews and `next dev`     |

- **To open it:** tap the clock, or Tab on a keyboard. Tab also puts it away again, whatever is open, and Escape goes one step
  back (feedback 353). M, N and T do the same for the map, Navigate and Transit, and from one of those they go to the other.
  With Shift, Tab goes from button to button, for who has no mouse.
- **In Settings** are also [your own keys, two ways to steer, and what a controller does](controls.md) (rows 21, 52, 438 and
  439), and on a computer [how good the picture is](#graphics). The owner says there how long the others wait when their
  connection is gone.
- **To stop** (feedback 238): "Save and quit" is always below the apps. For friends of the owner it says "Quit". It takes two
  taps, so nobody leaves by accident.
- **News** (row 287): the clock shakes and shows a red number, and so does the app that has it. An app says so with
  `news` in its entry. Now that is only the chat, for messages of others. Whoever wants less movement gets no shaking.
- **The city goes on** while you look at it. You stand still, and a car rolls out.
- **A new app** is one file and one line in a list: an id, a name, a colour, a picture and a screen. For a room that is
  `ROOM_APPS` in `room/apps.tsx`, and for every phone `OWN_APPS` in `designer/ownapps.tsx`. The tiles make room by themselves.
- **Flashes** is for this device, and it stays. Who told their device that they want less movement has it off.

## Hints

Who is new is told what to do at the moment they need it (row 78): a small box at the top left, one at a time.

| When                             | What it says                                        |
| -------------------------------- | --------------------------------------------------- |
| They just came in                | How to walk and run                                 |
| The first car they could take    | Which key or button takes it                        |
| Their first time at the wheel    | How to steer, the handbrake, the horn and the radio |
| The first gun in their hands     | How to aim and shoot                                |
| The first cash they earn         | It is not safe yet, and where to bring it           |
| The first bank with cash on them | Only what is in the bank counts                     |
| The first heat                   | Get out of the circle, and out of sight             |
| Somebody with a job              | How to talk to them                                 |
| 14 seconds in a stolen car       | A chop shop buys it                                 |
| After a minute                   | How to take out the phone                           |

- **Each of them once on this device,** and none any more from day 2 on. Who roams free has no days, and gets them too (proposed,
  question 217).
- **It goes** as soon as they did it, after 3 seconds at the least and 9 at the most. It waits while something else speaks: a job, a
  till, an officer, or the phone.
- **It names what they play with:** a key, also one they picked themselves, a button of their controller, or thumbs.
- **How:** when, in `play/hints.ts`. The words in `designer/hints.tsx`. A new one is one line in both.

## Easier to play

On the phone in the game: Settings, "Easier to play" (row 79). This device keeps it.

| What                | How                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------ |
| Text                | Normal, Bigger or Biggest: everything you read, on the screen and on the phone             |
| Clear police lights | One bright yellow that does not blink, the others hollow, and the number of them beside it |
| Shaking             | Your phone or controller shakes with a crash, a blast, a blow and your own gun             |
| Hints               | On or off, and all of them once more                                                       |
| Flashes             | On the screen before it, in Settings itself                                                |

- **The map and the buttons for thumbs** stay as big as they are (proposed, question 218).
- **The picture never shakes,** so there is no switch for that.
- **"Shaking" is only there** when something can. An iPhone cannot for a web page, but a controller on it can.
- **How:** `designer/comfort.ts` keeps it, and the styles are in `hints.css`. What shakes when is in `designer/buzz.ts`.

## Graphics

On the phone in the game: Settings, "Graphics" (row 446, feedback 276). A slider for how good the picture is. Only on a computer: a
phone has no such screen, and always Normal. This device keeps it, and it changes at once, also while you play.

| Step    | Pixels           | Parked cars and moored boats          | Streets past the edge of the screen |
| ------- | ---------------- | ------------------------------------- | ----------------------------------- |
| Low     | 1.5 times as big | Their main boxes                      | Ready from 20 metres                |
| Normal  | As designed      | Their main boxes                      | Ready from 20 metres                |
| High    | As designed      | All their parts, like those that move | Ready from 90 metres                |
| Highest | Half as big      | All their parts, like those that move | Ready from 90 metres                |

- **What it costs:** all parts are about half as many boxes again in a street, and no work worth measuring to make. The pixels are what
  a slow graphics card feels: Highest has nine times as many as Low.
- **What moves has all its parts in every step.** Without them it saves less than half a millisecond per picture, and there would
  be no headlights and sirens.
- **How:** the steps are `DETAILS` in `draw/detail.ts`, and the view reads its own `detail`.
- **At a table of blackjack, poker or roulette and at a claw machine** the pixels follow it too (`designer/cardlook.ts`,
  `designer/roulette/`, `designer/claw/`). Not yet at a coin pusher.

## The bill and Stats

What you did in one life is on a bill at the end of it, from the hospital or from the police (rows 412 to 414). The app has all of
them. Who counts is `play/lives.ts`, and it is on the owner's device for everybody.

| On the bill      | What counts                                                               |
| ---------------- | ------------------------------------------------------------------------- |
| How it ended     | The last bit that hurt you: shot by the FBI, run over, a bad fall         |
| People           | Who does not get up again by themselves, also in shops (question 197)     |
| Of them police   | Officers, also those in a station                                         |
| Of them FBI      | Agents: see [the police](police.md#heat-4-and-5-rows-327-to-329)          |
| Bullets          | Shots of every gun that shoots bullets. No rockets, no fire               |
| Damage, in total | All that your wrecks, blows and jumps paid, with the combo (question 198) |

- **It is there for 4 seconds**, while it is black on the way. Nobody can skip it. Half a second longer than before you see
  yourself lie there first.
- **A life begins when you wake up.** Whoever a friend helps up goes on with the same one.
- **The app** has your totals on top, then the life that goes on now, and then the last 20. The code and the numbers both only
  load when you open it.
- **In a save** (question 196): the totals, this life and the last 20. A save from before this begins with nothing.

## The big map

Tap the minimap, or press M (row 286). On a wide screen the phone lies on its side for it, on a phone that you hold
upright it stays upright. An app asks for that with `wide` in its entry.

- **Move it** as on the page of the map maker: drag, scroll, pinch, the arrow keys, + and -. From 90 metres high up to
  the whole city.
- **What is on it:** streets, water, parks, from close by the buildings, the lines of trams and trains, names, hospitals,
  bags with cash, and everybody who plays.
- **Buttons:** closer, further away, back to me, the whole city, and lines on or off. It stays with you until you drag it
  away.
- **How:** the same squares as the minimap, in eight sizes (`draw/squares.ts`). As long as a sharp one is not there yet
  you see the blurred one from further away.
- **Your waypoint** (feedback 313): tap a spot, a friend, a bag or a hospital. A pink pin is there at once, on the minimap too, and no
  line leads there. It goes away when you are there, when you take it away with ✕, or when you pick another one.
- **To be led there:** press "Navigate" or "Transit" below its name. In a test version a third button puts you there: "Teleport"
  (feedback 319). In a building that is the pavement before it, in the water you swim.

### During a mission

- **The minimap only shows what belongs to it** (feedback 321), and what you cannot do without: safehouses, friends, bags with cash,
  the police, closed bridges and your own pins. Banks, chop shops, your cars, marinas and other jobs are only on the big map then.
- **Where to go next** (feedback 320): when a mission sends you to another place, more than 60 metres away, the phone shows a message
  of Odd Jobs for 16 seconds, with "Set a waypoint". The same stands at the top of that app, with "Navigate" beside it. That pin moves
  along with a van or a ship, and is gone when the mission goes on to something else.

## Navigate

Open the app, or press N. Pick a place, a bag or a friend from the list, or a spot on the big map (rows 281 to 283).

- **Your bags** are at the very top of the list (feedback 277): every bag with cash that you dropped, the closest first, with
  what is in it and how far it is. Below your friends are the bags of the others. A bag stays the goal while it moves on the
  deck of a ship, and when somebody else picks it up it says "Somebody has it now".
- **The way** is a pink line on the minimap and on the big map, with a pin at its end. Under the minimap it says how far
  it still is. Tap that to stop or to go somewhere else.
- **On foot** it is the shortest way, **in a car** the quickest one, so more over big roads. It changes when you get in
  or out.
- **Another way than the line?** Then there is a new line at once. It only knows the streets: it does not see fences,
  one-way ramps or traffic.
- **There** is within 8 metres on foot and 18 in a car. A spot in the middle of a block ends in the street beside it.
- **A friend** stays the goal while they move, until you stop it or they leave the city.
- **In a train or a station** there is no line, only the pin. It goes on in the street where you come out.
- **How:** `play/streets.ts` works out once how far every corner of the city is from the goal. After that the way from
  anywhere is known. `play/guide.ts` keeps it up to date, on your own device alone.
- **Closest shop:** it looks further and further away. The shops of the whole city are worked out a few houses at a time
  while you play, because all at once takes seconds on a phone.

## Transit

Open the app, or press T. The same list and the same map as Navigate. Only one of the two leads you at a time.

- **It says one thing at a time** under the minimap, in the colour of the line: "220 m, to Low Rock Central, exit A",
  "M2 in 0:50", "Get on M2", "Off in 2 stops", "Get off here". In the app you see the whole trip, and on the big map its
  lines.
- **The walks** go by Navigate, with the pink line. When walking is quicker than anything that drives, it says so.
- **For a tram you go to its platform**, mostly in the middle of the road: "Go to the platform". Only there you see the board
  and can get on, and only what stops on that side (feedback 167 to 169).
- **It goes by the real timetable** (`map/journey.ts`), and at a stop by the board there. "On the other side" means the
  other side of the road, or the other platform.
- **Do something else** and it thinks again. Missed your stop? Then it says the best thing from the next one, because
  you cannot turn a train round (row 282). On a walk it looks every 8 seconds whether there is something better.
- **A friend:** it brings you to the part of the city they are in. When they go somewhere else it is another trip.
- **How:** `features/transit/rules-plan.ts` keeps an eye on what you do. The test has a robot that only does what the
  phone says, and has to arrive.
- **To another island** you stay on board: the train goes through the tunnel, and the bus over the bridge (row 288). For
  the traffic that bus is one line that goes round over both islands (`traffic/overbridge.ts`).

## Cheats

Only in PR previews and `next dev`. The app is a piece of code of its own that a release does not have:
`scripts/check-test-tools.mjs` looks for it after every build.

- **Teleport** has all friends, malls, hotels, shops, stops and buyers: the one list of `play/places.ts` that Navigate
  and Transit have too (row 283). The search looks at the name, at what a shop is, and at its group: "gun" also finds
  gun shops with another name. It has a screen of its own, so the cheats are there at once (feedback 243). An app is such
  a screen of another one with `under` in its entry: then it has no tile, and "back" goes to that app.
- **Boilerman** makes you invincible: endless bullets, health and armour, and nothing knocks you over. It turns those four
  switches on or off together. The police can still arrest you. With all four on you wear the suit of a walking steam
  boiler (`play/boiler.ts`, `draw/folk/boiler.ts`), and everybody in the room sees it.
- **Never knocked over** (`steady` in `people/health.ts`): no explosion, car, blow, crash or fall gets you off your feet.
  What you do yourself still does: a jump, or getting out of a car that drives.
- **Endless** bullets, health and armour are switches (feedback 242). They stay on until you turn them off or reload.
- **Health, armour and weapons** are for you alone: your own device keeps count of those.
- **Cash, the time, the weather and a car** go through the owner's device, because everybody has to agree on them. The
  chat says who asked. They are host tools (`tools/host.ts`), as in Mine or Die. A new one is a case there, and an entry
  in `tools/page.ts` and in the app.
- **The time** only puts the clock ahead. Trams and traffic go on as they were. A save keeps the clock and the weather,
  and a release puts them back.
- **Speed and ping** opens the shared panel of the test tools, with a frame counter and a speed recorder.
