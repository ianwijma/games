# Crime or Die: keys and a controller

Feedback 252 and 253, rows 438 and 439 in [decisions-2.md](decisions-2.md). What thumbs do on a phone, and what every key is for,
is in the [README](README.md#controls).

## Two ways to steer

Rows 21 and 52. On the phone in the game: Settings, "Steering". For cars, bikes and boats, and this device keeps it.

| With            | Point the way                                                         | Turn the wheel                                                          |
| --------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Your thumb      | Push where the car should go, further is faster. **This is as usual** | Left and right turn the wheel, up is the gas, down is the brake         |
| Keys            | WASD press where the car should go                                    | A and D turn the wheel, W is the gas, S the brake. **This is as usual** |
| The stick (pad) | Push where the car should go, with the triggers as pedals             | Left and right turn the wheel. **This is as usual**                     |

- **Only what you have:** a phone shows the choice for a thumb, a computer the one for keys. That of a controller is with the
  controller.
- **On foot** nothing changes.

## Your own keys

On the phone in the game: Settings, "Your own keys". Tap a key, and press the new one.

| Point               | How                                                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| Everything has two  | A first and a second key, such as W and the arrow. The screen shows the first one                         |
| A key that is taken | They change places, and it says so. So nothing is left without a key by accident                          |
| No key              | "No key" takes it away. "The usual keys" puts everything back                                             |
| What stays          | Numbers pick a weapon or buy something. Escape goes one step back. Ctrl, Alt and F5 are for the browser   |
| Where it is kept    | In the browser of this device, and only what is not as usual (`crime-or-die:keys`)                        |
| Another keyboard    | It goes by where a key is. Chrome and Edge say what is on it, so on a French keyboard you see Z and not W |

**Everything can have a key.** These have none until you pick one:

- **Only one kind of thing:** get in, pick up, tram and train, or talk and play. E does the first of all that is there, as the wheel
  on a phone does (row 340). With a key of its own you choose, and the button on the screen says that key.
- **The next weapon** and the one before it, through everything you have.
- **Every app** on the phone, such as Stats or Odd Jobs.

## A controller

Plug it in or pair it, and press a button. It works wherever the browser knows it: a computer, a phone or a tablet. The screen then
says A, ✕ or B, as is written on yours. Touch the screen, a mouse or a key, and it is as before.

| Button           | On foot                                 | In a car                 |
| ---------------- | --------------------------------------- | ------------------------ |
| Left stick       | Walk, and all the way to run            | Steer                    |
| Right stick      | Aim                                     | Aim, or turn a turret    |
| RT               | Hit or shoot                            | Gas                      |
| LT               | -                                       | Brake, and backwards     |
| RB               | Hit or shoot                            | Shoot                    |
| LB               | Next weapon. Hold it for all of them    | The same, or the trailer |
| A                | Climb, or jump off                      | Handbrake                |
| B                | Give up, or go outside                  | Nitro, water or lift     |
| X                | Sell, or bank                           | Sell                     |
| Y                | What you want most, and hold it to help | Get out                  |
| Menu             | The phone                               | The phone                |
| Up               | The phone                               | Next radio station       |
| View             | The map                                 | The map                  |
| Hold down        | Put your bag down                       | The same                 |
| Hold left        | Take a friend's cash                    | -                        |
| Right            | -                                       | Seatbelt, or a helmet    |
| Press left stick | Further away                            | Horn                     |
| Press the right  | Closer                                  | The same                 |

- **It is proposed** what every button does: question 209. You cannot change them yet: question 210.
- **Two ways to steer** (rows 21 and 52, question 211): the stick turns left and right, or you push it where the car should go, as on
  a phone. The switch is in Settings, "Controller", above this same list. This device keeps it.
- **It aims with you,** as a thumb does: close to somebody is good enough.
- **Hold for what you would be sorry for:** a thumb slips over the cross easily.
- **On every other screen** the cross or the left stick goes from button to button, with a yellow ring. A chooses, B goes one step
  back, and the right stick scrolls. That is the lobby, the vote, the phone, a till, a casino and the report of the day.
- **On the big map** the stick moves the map, the triggers zoom, and A picks what is in the middle.

## How it fits in

| Part                              | File                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------- |
| Which key does what               | `play/keys.ts`: `DOES`. A new action is one more line there                           |
| What is kept, and the list        | `designer/ownkeys.tsx`. `<Key does="use" />` draws the right key or button            |
| Which way they steer              | `designer/steering.ts`, and the choice in `designer/steering-app.tsx`                 |
| What the sticks and buttons say   | `designer/controller.ts`, without a browser                                           |
| Asking the browser, every picture | `designer/pads.ts`. Whatever lies over the game hears it first                        |
| Walking over buttons              | `designer/padmenus.tsx`. Those screens know nothing of it: they are made of buttons   |
| What they want in the game        | `designer/play.tsx`. A key and a button of the controller go through the same `press` |
