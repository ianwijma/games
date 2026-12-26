# 47. Hospitals and other public buildings, inside

Study for the game, 2026-12-25, for row 146 of [feedback.md](../feedback.md). Hospitals first, then fire
stations, then town hall and court. Banks and police stations are in a study of their own. Everybody in
this city is an adult.

## Recommendation

1. **Only the ground floor and one ward open.** The rest is closed doors. Up to GTA V only part IV has
   hospitals you can always walk into, and those have little more than a waiting room, a ward and emergency.
2. **You wake up on the ground floor**, in a room called Recovery with 8 beds: one for each player. Its
   door is always open. The farthest bed is 33 m from a way out: 8 s walking, 5 s running (M).
3. **Never make somebody sneak out who just woke up.** Hotline Miami, also seen from above, did that once,
   and that level ended up in a list of the worst stealth parts in games (V G6).
4. **Every hospital is a ring:** hall, emergency, back corridor, hall. With 4 to 6 ways out.
5. **Three plans for three looks:** the tower is big and busy, the cross has a round desk with four arms,
   the park has one long old ward with garden doors. The doctor's shop we have becomes the clinic.
6. **Then the fire station**, because it is small and has the best toy: a pole. Then the outside of a town
   hall and a court. Their insides matter only when there are police.
7. **Build one reader for text plans first.** All plans here are text. Line = `b`, column = `a`.

**Marks.** V = read in the source. S = only seen in a search summary, check it first. M = measured or
calculated by me, or read in our code. I = my own idea or estimate. The code after V or S is the source in
the [list](#sources). All plans, names, prices and seconds for our game are I, unless marked.

---

# Part A. Hospitals

## 1. What we have now

Calculated from the generator on the default map, code WR25MU (M). Read-only, nothing was written.

| Building         | On the map | Wide x deep        | Floors  | On 8 other maps               |
| ---------------- | ---------- | ------------------ | ------- | ----------------------------- |
| `hospital-tower` | 1          | 96 x 58 m          | 13      | 55 to 96 x 42 to 58, 10 to 13 |
| `hospital-cross` | 3          | 78 x 78 (one 76.5) | 5 and 7 | 68 to 78 square, 5 to 7       |
| `hospital-park`  | 1          | 76 x 40            | 5       | 67 to 76 x 40, 4 to 6         |
| `hospital`       | **0**      | -                  | 5       | 24 to 63 x 27 to 43, 7 times  |

- One floor is 3.8 m. There are 5 hospitals, on 3 of the 5 islands. The small `hospital` only stands
  where no block was free, so `shot design:hospital` finds nothing on the default map.
- The rectangle is not the building. What really stands there, at the largest size:

| Building | Parts (M, from `designs.ts` and `campus.ts`)                                                                                 | Red lane ends at   |
| -------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Tower    | Base 96 x 58, 11 m high: 3 floors. Tower A over a 6 to 42, b 15 to 49. Tower B, with the helipad, over a 54 to 90, b 9 to 49 | The front, a 13–21 |
| Cross    | Front and back arm 25 m wide. Left and right wing 26 x 25 m. Glass roof before the front arm                                 | Left wing, b 26    |
| Park     | Body 76 x 28 m from b 12. Low box of 15 x 12 m before it, glass porch 15 x 7 m. The middle, a 23 to 53, is the highest       | Low box, a 7–15    |

- **Mind the direction.** `a` grows to the right only when the street is at the **top** of the picture. I
  checked that on pictures of all three (M). So every plan here has the street at the top. The plans of
  [40](40-missing-shops-and-buildings.md) have it at the bottom: read into code as they are, they come out mirrored.
- Who goes down: 5 s of "off to the hospital", then `wake()` puts them on the pavement before the closest
  one with 100 health and no armour (M).
- Two ambulances are parked beside each red lane (M). A rescue starts anywhere out of sight, not there.
- A doctor's shop exists already: Take Two and Run, 9 to 14 m wide. Stitches there cost $80 (M).

## 2. Real hospitals

**Four kinds:** a clinic (waiting room, desk, rooms of about 12 m², no beds, I). An emergency department: on the
ground floor, at night sometimes the only way in (V R1). A base with a tower: machines and theatres low, wards
high, goods in the cellar, all by lift (S R10). Wings: light for each ward, but long walks (S R10).

### Sizes

| Room                    | Real                                                                                 | Mark | Ours           |
| ----------------------- | ------------------------------------------------------------------------------------ | ---- | -------------- |
| Waiting room, emergency | 25 to 50 m² for 15 to 60 bays                                                        | V R1 | 130 m² and up  |
| Triage room             | 13 m²                                                                                | V R1 | A desk         |
| Resuscitation bay       | 25 m², 1 to 5 of them. A very big hospital has one of 30                             | V R1 | 1 or 2 of 45   |
| Treatment bay           | 12 m². A closed room 15                                                              | V R1 | 12             |
| Ambulance lobby         | 12 m², and 6.5 for each waiting trolley. Washing room beside it, 8                   | V R1 | 60 to 165 m²   |
| Nurse station           | 10 to 30 m²                                                                          | V R1 | About 50 m²    |
| Corridors               | 30 to 45% on top of all rooms                                                        | V R1 | About half     |
| Theatre                 | 55 m². Before it a room of 19 to fall asleep in, washing 7 to 11, preparing 12 to 20 | V R4 | Closed         |
| Recovery after theatre  | 16 beds for 8 theatres                                                               | V R4 | -              |
| Ward                    | 24 beds: 12 rooms of 19 m² with a shower of 4.5, and 3 rooms of 64 with 4 beds       | V R5 | 14 rooms of 24 |
| Intensive care          | At least 25.5 m² a bed                                                               | V R6 | Closed         |
| Landing pad             | On the ground a paved circle of 18 m. Raised: at least 25 m square                   | V R8 | Exists         |
| Bed                     | 2.4 x 1.05 m                                                                         | V R3 | 2.5 x 1        |
| Corridor for beds       | 2.15 m with places to pass, **2.96 m where two beds pass**                           | V R3 | 3 m            |
| Corridor for people     | 1.5 m, busy ones 1.8 to 2.1                                                          | V R3 | 3 to 5 m       |
| Lift for a bed          | 1.8 x 2.7 m inside, door 1.37                                                        | V R3 | 3 x 3          |

### What lies next to what, and why

| Rule                                                                                                                                | Mark     | In our plans                            |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------- |
| Two doors with a roof: one for ambulances, one for who walks in. They do not pass each other                                        | V R2     | Yes                                     |
| From the ambulance straight to resuscitation, never through the waiting room                                                        | V R2     | Yes, about 10 m                         |
| The first person you meet is the triage nurse, who sees everybody come in                                                           | V R1     | Desk opposite the door                  |
| The treatment bays lie round one nurse station                                                                                      | V R1     | Yes: from above that reads at once      |
| A scanner close by. A quick way that is not public to theatres, intensive care and the helipad                                      | V R1     | Scanner in tower and cross. Rest closed |
| Visitors never walk through treatment                                                                                               | V R1     | **No.** We want the ring. See section 4 |
| The short stay ward belongs to emergency but has its own way for visitors                                                           | V R1     | That is our Recovery                    |
| A ward is one corridor, an L, a T, a cross or a racetrack: rooms outside, stores in the middle. The nurse station sees the corridor | V R9     | Racetrack, so no dead end               |
| Theatre: clean things come through the preparing room, used ones leave through a dirty room                                         | V R4     | Closed                                  |
| Intensive care: visitors and patients have different doors. The visitors' one has a bell                                            | V R6     | A closed door with a lamp               |
| The dead have a door of their own that visitors cannot see                                                                          | V R7     | Back corridor                           |
| Two ways up to a roof pad. The public cannot use that lift, nor the bed lifts                                                       | V R3, R8 | One lift for all, the second is scenery |

### Who goes where, and what is locked

| Who      | Way in                          | Goes to                            | Never comes in              |
| -------- | ------------------------------- | ---------------------------------- | --------------------------- |
| Patient  | Ambulance hall, or waiting room | Bay, scanner, ward, home           | Stores                      |
| Visitor  | Main hall                       | Desk, lift, one room. Shop, coffee | Theatres, stores            |
| Staff    | Side door                       | Everywhere, with a card            | -                           |
| Goods    | Back door, cellar               | Kitchen, laundry, pharmacy, wards  | The main hall               |
| The dead | Back corridor                   | Morgue, then a plain van           | Any place where people wait |

Locked in reality (V R1, R5, R6, R7, or I): medicine room, staff rooms, theatres, intensive care, morgue,
the lift to the roof. The whole emergency department can be locked down at once (V R1): useful for later.

**Not looked up:** sizes of kitchen, laundry, pharmacy and laboratory. In our plans they are closed.

## 3. Hospitals in games

| Game                      | Go in?                                       | What is there                                                                                                         | Mark          |
| ------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------- |
| GTA III to San Andreas    | No                                           | You come back at the door. It costs $100 to $1,000 and your guns. III has leftover text of a doctor inside            | V G1          |
| **GTA IV**                | **Two of them, always.** One inside for both | Waiting people, ward with patients in beds, emergency room, a sealed room with red light. First aid, a drinks machine | V G2, G3      |
| GTA V                     | No. Once in a side mission, then boarded up  | You see corridors through the glass. You come back at the street door                                                 | V G4, S G5    |
| GTA V, the morgue         | Only in one mission                          | You wake up between the dead, find your guns upstairs, go out through a window                                        | S G16         |
| GTA VI                    | Unclear                                      | One fan site says only in a mission, another says the front hall is open. Neither shows proof                         | V, S G13      |
| Saints Row 2              | A few parts. Two floors only in one mission  | Theatre, lift, long hallway, roof with a helicopter. **The lifts do not work outside the mission**                    | S G7          |
| Sleeping Dogs             | In missions                                  | Fight in the lobby, lift, stand guard at a bed while they come from both ends of the corridor. Once as a doctor       | S G9          |
| Hitman, a private clinic  | It is the whole level                        | Three layers: resort, theatres, morgue. Round routes. **Your clothes open doors, and the door shows for whom**        | V G8          |
| Hotline Miami, from above | One level                                    | You wake up hurt, without a weapon, and must sneak out                                                                | V G6          |
| Two Point Hospital        | You build it                                 | Halls at least two squares wide. Small rooms, close together. The bed, the desk and the machine name the room         | V G10, last I |
| Roleplay servers of GTA V | Yes, added by fans                           | A desk, a bed, 20 s, a bill. Are there players who are doctors? Then the desk is closed                               | V G12         |

I found nothing about the inside of hospitals in GTA 1, GTA 2, Chinatown Wars, Watch Dogs and Mafia.

**What works**

- **A drinks machine that heals and a first aid kit** (V G2, G3). A small reason to walk in.
- **A place to hide.** A fan wiki advises the hospital of GTA IV for a long shootout: many rooms (V G3).
- **Waking up inside is wanted:** there are mods for it for IV and V (V G11, S G17). Also good: guarding a
  bed from two sides, and a doctor's coat as a key (S G9, V G8).

**What goes wrong**

| Problem                                                               | Where                    | What we do                                                   |
| --------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------ |
| You wake up weak, must sneak out, and who is seen starts again in bed | Hotline Miami (V G6)     | You wake up whole. Nobody stops you                          |
| Every death costs all guns and an escape                              | The morgue mod (V G11)   | A walk of 8 s. Guns stay yours, as now                       |
| Open once, then boarded up                                            | GTA V (V G4)             | What is open stays open                                      |
| A lift that does nothing                                              | Saints Row 2 (S G7)      | A lift that is there works, and shows only floors that exist |
| The map mixes all floors                                              | Saints Row 2 (S G7)      | A friend on another floor gets a tag "floor 4"               |
| One sliding door, and a car in it blocks it                           | GTA IV (V G2, S G18)     | 4 ways out or more                                           |
| Corridors too thin, people bump and slow down                         | Two Point (V G10, S G10) | 3 m at least                                                 |

## 4. Seen from above, on a phone

- Inside a building with floors the camera shows **24 m on the short side** (M, `reachOf`). On a phone of
  19.5 by 9 that is 24 x 52 m. On a screen 390 points wide, 1 m is 16 points and a person about 10.
- You walk 4 m/s and run 7 m/s. You are 0.6 m wide (M). So a room of 20 m is 5 s.

| Part                 | Least | Good     | Why                                                                       |
| -------------------- | ----- | -------- | ------------------------------------------------------------------------- |
| Corridor             | 3 m   | 4 to 5 m | Two trolleys, or two players and a nurse                                  |
| Door on the ring     | 2 m   | 3 m      | You run through it with a thumb. Opens by itself, never closes on anybody |
| Door of a small room | 1.3 m | 2 m      | As in the hotel (M)                                                       |
| Street door          | 3 m   | 4 to 6 m | 8 players may leave at once                                               |
| Between two beds     | 2.5 m | 3 m      | One stands, one passes                                                    |
| Dead end             | -     | 6 m      | No longer than a treatment bay                                            |

**What reads well from above (I):** white beds in a row with a coloured blanket, the round ring of a nurse
station, the scanner (a doughnut), the red lane that goes on over the floor inside, blue curtains. **What does not:**
signs on walls, equipment on walls, anything grey on grey.

**How you find your way out**

1. **A green line on the floor** from every bed in Recovery to the street door. It is paint, not a hint
   that pops up. Red leads to emergency, blue to the lifts.
2. Every way out glows green and throws light on the floor inside. Each part has its own floor colour.
3. The way out of Recovery is a gap of 2 to 3 m without a door in it. In the tower and the park it has windows too.
4. After 10 s inside, an arrow at the edge of the screen shows the closest way out.

**Where we leave reality:** here everybody may walk through emergency. Staff shout "Not that way!" and let
you go. That gives the ring, and the ring is why nobody gets trapped.

## 5. Four plans

One character is 1 m. **The street is at the top.** Column = `a`, line = `b`. Walls are drawn 1 m thick, in
the game they are 0.3 m. A script checked all plans of this study (M): you can walk to every open spot, and
from every single way out you reach all of it, also when the others are blocked.

| Sign | What                        | Sign | What                   | Sign | What                            |
| ---- | --------------------------- | ---- | ---------------------- | ---- | ------------------------------- |
| `#`  | Wall                        | `d`  | Inner door or gap      | `C`  | Counter, desk, bench of a judge |
| `=`  | Window                      | `x`  | Locked door            | `N`  | Nurse station                   |
| `D`  | Street door                 | `%`  | Closed, nobody gets in | `c`  | Chairs                          |
| `A`  | Big door, for a vehicle     | `S`  | Stairs, 12 x 4 m       | `s`  | Cupboard, shelf                 |
| `E`  | Second way out, always open | `L`  | Lift, 3 x 3 m          | `m`  | Machine                         |
| `b`  | Bed                         | `t`  | Trolley                | `k`  | Table                           |
| `w`  | Bath, washing               | `p`  | Plant                  | `.`  | Floor                           |

### The tower: Saint Relapse

Downtown, big, bright and much too busy. The first 34 m of the 58 are open, the rest is closed.

```text
#=======######AAAAAA########DDDD#####=======#DDDDDD#=======##=====================#===#DDD#====#
#www..sss.#.............#...........#.......................#..bs...bs...bs...bs..#............#
#.........#.tt.......tt.#........cc.#.p...................p.#..b....b....b....b...#...........s#
#.........d.............#.cc........#.......................#.....................#s..........s#
#.........d.............#...........d.......................#.....................#s..........s#
#.........#.............#.cc........d.......................d.....................#s...ss.ss..s#
#.........#.............#...........d.......................d.....................#...........s#
###############dddd######...........#.......................d.....................#...........s#
#.ss......#.............#m..........#.......CCCCCCCC........#.....................#CCC........s#
#..tt...................#...........#.......C......C........#.....................#...........s#
#.......................#.CCCCC.....#.......................#.....................#............#
#.......................#...........#.......................#..b....b....b.......s#............#
#.........#.............#...........#.......................#..bs...bs...bs....bbs#............#
###########.............########ddd##.......................################ddd########ddd######
#.ss......#.........................#...cc.....................................................#
#..tt...............................#..........................................................E
#...................................#...cc....mm...............................................E
#..............NNNNNNNNN......sss...#.........mm...............................................#
#..............N.......N............#...cc.....................................................#
#.........#....N.......N............#.......................####SSSSSSSSSSSS#ddd#ddd###ddd######
###########....N.......N............#................cc.....#%%#SSSSSSSSSSSS#LLL#LLL#..........#
#%%%%%%%%%#....N.......N............d.......................#%%#SSSSSSSSSSSS#LLL#LLL#........CC#
#%%%%%%%%%#....NNN...NNN............d................cc.....#%%#SSSSSSSSSSSS#LLL#LLL#..........#
#%%%%%%%%%#.........................d.......................#%%######################...mmm....#
#%%%%%%%%%#.........................#mm...................p.#%%%%%%%%%%%%%%%%%%%%%%%#...mmm....#
#%%%%%%%%%#.........................#########################%%######################....t.....#
###########.........................#%%%%%%%%%%%%%%%%%%%%%%%#%%#SSSSSSSSSSSS#%%%%%%%#....t.....#
#...................................#%%%%%%%%%%%%%%%%%%%%%%%#%%#SSSSSSSSSSSS#%%%%%%%#ss........#
#...#...#...#...#...#...#...#...#...#%%%%%%%%%%%%%%%%%%%%%%%#%%#SSSSSSSSSSSS#%%%%%%%#..........#
#...#...#...#...#...#...#...#...#...############################SSSSSSSSSSSS##xx###########dd###
#...#...#...#...#...#...#...#...#...d..........................................................E
#.t.#.t.#.t.#.t.#.t.#.t.#.t.#.t.#...d..........................................................E
#ct.#ct.#ct.#ct.#ct.#ct.#ct.#ct.#...d..........................................................E
################################################################################################
```

- **Front, left to right:** washing room, ambulance hall, waiting room with the triage desk, main hall with
  the info desk, Recovery, chemist (our Cahoots) with a street door of its own.
- **Behind:** two resuscitation rooms, 8 bays round the nurse station, stairs, lifts, scanner. The locked
  door at the bottom is the medicine room.
- **Two rings:** the main hall with the waiting room and emergency, and the back corridor of the staff.
- The stairs and lifts lie in tower B, so they come out right on the ward (M).

### The ward upstairs, and the clinic

Left the ward, 36 x 31 m. Its left end is `a` 54 and its first line `b` 9 of the tower. Right the clinic, 14 x 16 m.

```text
#====#====#====#====#====#====#====#    #====DDD#====#
#...c#...c#...c#...c#...c#...c#...c#    #...........p#
#bb..#bb..#bb..#bb..#bb..#bb..#bb..#    #c...........#
#....#....#....#....#....#....#....#    #c...........#
#ww..#ww..#ww..#ww..#ww..#ww..#ww..#    #c.......CCCC#
#ww..#ww..#ww..#ww..#ww..#ww..#ww..#    #c...........#
###dd###dd###dd###dd###dd###dd###dd#    #mm..........#
#..................................#    ######dd######
#..................................#    #tt..#..#..tt#
#..................................#    #....d..d....#
#...######SSSSSSSSSSSS#ddd#ddd##...#    #s...#..#...s#
#...#%%%%#SSSSSSSSSSSS#LLL#LLL##...#    ######..######
#...#%%%%#SSSSSSSSSSSS#LLL#LLL##...#    #s...#..#...s#
#...#%%%%#SSSSSSSSSSSS#LLL#LLL##...#    #....d..d....#
#...#%%%%#######################...#    #tt..#..#..tt#
#...#%%%%%%%%%%%%%%%%%%%%%%%%%%#...#    ######EE######
```

- **Ward:** lines 16 to 30 are lines 14 to 0 upside down, with two changes. Where the lifts are, `a` 23 to 30, is the
  nurse station, open to the corridor. The dark block at `a` 5 to 8 has a locked door: medicine.
- So: 14 rooms of 4 x 6 m round a racetrack, and two stairs that come out in different corridors downstairs.
- **Clinic:** Take Two and Run, now with real rooms: four of 12 m². The back door leads to the alley.

### The cross: Crossed Fingers

Suburbs, green and new. From the round desk you see all four arms. The back arm is closed. **The drawing
begins at `b` 13.** Before it lies only the street door at `a` 36 to 41, the same hall of 8 m wide, and two of
our ordinary shops of 7 x 12 m with a door to it at `b` 5 to 7: a chemist on the left, coffee on the right.

```text
                          #########c......c#########
                          #.......#........#.......#
                          #.......#........#.......#
                          #.mmm...#........#.cccc..#
                          #.mmm...#........#.......#
                          #..t....d........d.......#
                          #..t....d........d.......#
                          #.......d........d..cccc.#
                          #.......#........#.......#
                          #.......#........#..cccc.#
                          #.CC....#p......p#.......#
                          #.......#........#.......#
                          #.......#........#.......#
#=========###AAAAAA################........########=====#======##############
#.....ss..#..........#%%%%#........................#.....#......#%%%%%%%%%%%%#
#.tt......#.tt.....ss#%%%%#.cc..................cc.#.bb..#.bb...#%%%%%%%%%%%%#
#.........d..........#%%%%#........................#.....#......#%%%%%%%%%%%%#
#.........d..........#%%%%#.cc..................cc.#.....#......##############
#.tt......d..........#%%%%#........................#.....#.bb...#SSSSSSSSSSSS#
#.........#..........#%%%%#.cc.....................#.....#......#SSSSSSSSSSSS#
##############dddd#########........................#ww...#ww....#SSSSSSSSSSSS#
#.........................#..........CCCC..........###dd####dd###SSSSSSSSSSSS#
#.....................CCC.#.........C....C.........#.........................#
#.........................#.........C....C.........#.........................#
#.........................#..........C..C..........d.........................#
E.......NNNNNNNNN.........d........................d..........NNNNN..........E
E.......N.......N.........d........................d..........N...N..........E
#.......N.......N.........d........................#.........................#
#.......NNN...NNN.....cc..#........................#.........................#
#.........................#.mm..................p..#.........................#
#.....................cc..#........................###dd####dd####dd####dd####
#.........................#........................#ww...#ww...#ww...#ww.....#
#.........................#........................#.....#.....#.....#.......#
#...#...#...#...#...#...#####ddd#ddd#SSSSSSSSSSSS###.....#.....#.....#.......#
#...#...#...#...#...#...#%#%#LLL#LLL#SSSSSSSSSSSS#%#.....#.....#.....#...bb..#
#...#...#...#...#...#...#%#%#LLL#LLL#SSSSSSSSSSSS#%#.....#.....#.....#.......#
#.t.#.t.#.t.#.t.#.t.#.t.#%#%#LLL#LLL#SSSSSSSSSSSS#%#.bb..#.bb..#.bb..#.bb....#
#ct.#ct.#ct.#ct.#ct.#ct.#%#%######################%#.....#.....#.....#.......#
####################################################=====#=====#=====#=======#
```

- **Front arm:** after the two shops the scanner on the left and a quiet room on the right.
- **Left wing:** emergency. **Right wing:** Recovery in 6 rooms with 8 beds, and a door to the garden.
- The glass box on top of the middle lets light fall on the round desk: the one spot everybody remembers.
- Upstairs: the ward in the right wing. Its second stairs come out beside the garden door.

### The park: Back Again General

Poor side. Old, green tiles, one long ward with 12 beds, never enough chairs. **The drawing begins at `b` 12.**
Before it stand two boxes. The ambulance hall, `a` 3 to 19 and `b` 0 to 12: big door at `a` 8 to 13, side door for
the crews at `b` 6 and 7. The glass porch, `a` 30 to 45 and `b` 5 to 12: street door at `a` 35 to 40.

```text
#########dddd######################......########==========================#
#s......#..............sss..#...................#..bs..bs..bs..bs..bs..bs..#
#.tt........................#...............ccc.#..b...b...b...b...b...b...#
#...........................d..CCCC.............#..........................#
#...........................d...................#..........................#
#.tt........................d...................#..........................#
#.......#....NNNNNNNN.......#...................d..........................#
#########....N......N.......#...................d...........NNNN...........E
#............N......N.......#.ccc...............d...........N..N...........E
#............NNN..NNN.......#...................#..........................#
#...........................#.ccc...............#..........................#
#...........................#...............ccc.#..........................#
#...#...#...#...#...#...#...#.ccc...............#..........................#
#...#...#...#...#...#...#...#...............ccc.#..........................#
#.t.#.t.#.t.#.t.#.t.#.t.#...#...................#..b...b...b...b...b...b...#
#ct.#ct.#ct.#ct.#ct.#ct.#...#mm................p#..bs..bs..bs..bs..bs..bs..#
#########################ddd########......##################################
#..........................................................................#
E..........................................................................#
E..........................................................................#
#####xx############ddd######SSSSSSSSSSSS#ddd#ddd#####ddd#######SSSSSSSSSSSS#
#%%%%%%%%%%%%%#............#SSSSSSSSSSSS#LLL#LLL#............##SSSSSSSSSSSS#
#%%%%%%%%%%%%%#............#SSSSSSSSSSSS#LLL#LLL#.cccc..cccc.##SSSSSSSSSSSS#
#%%%%%%%%%%%%%#CCCCCCCCC...#SSSSSSSSSSSS#LLL#LLL#............##SSSSSSSSSSSS#
#%%%%%%%%%%%%%#............######################.cccc..cccc.###############
#%%%%%%%%%%%%%#ssssssss....#%%%%%%%%%%%%%%%%%%%%#............#%%%%%%%%%%%%%#
#%%%%%%%%%%%%%#.........ss.#%%%%%%%%%%%%%%%%%%%%#.....p......#%%%%%%%%%%%%%#
############################################################################
```

- One hall for everybody: who waits, who visits, who faints. The long ward on the right is Recovery.
- Back row: chemist, stairs, lifts, chapel, second stairs. Closed: kitchen and laundry.

### Size, floors, people, colours

|                            | Tower                                                      | Cross                                       | Park                                | Clinic                         |
| -------------------------- | ---------------------------------------------------------- | ------------------------------------------- | ----------------------------------- | ------------------------------ |
| Fits from                  | 54 x 34 m                                                  | 68 x 68                                     | 60 x 38                             | 9 x 12                         |
| When it is smaller         | Drop scanner, chemist, 4 of the bays                       | Every arm 3 m shorter, 5 bays               | 8 beds, 4 bays                      | 2 rooms                        |
| Floors you visit           | 0, one ward, later the roof                                | 0, one ward                                 | 0, one ward                         | 0                              |
| Ward                       | Racetrack, 14 rooms. Tower B under 30 m wide: one corridor | One corridor, 25 m deep, 10 rooms           | Racetrack, 28 m deep, 14 rooms      | -                              |
| Ways out downstairs        | 6                                                          | 4                                           | 4                                   | 2                              |
| Farthest bed to a door (M) | 32 m                                                       | 33 m                                        | 32 m                                | -                              |
| People at 14:00            | 30: 12 staff, 10 patients, 8 visitors                      | 22                                          | 24, half of them waiting            | 5                              |
| People at 03:00            | 14: 7 staff, 7 patients, some drunk                        | 9                                           | 13                                  | Closed 20:00 to 08:00          |
| Busy                       | 18:00 to 02:00                                             | 10:00 to 16:00                              | Always                              | 09:00 to 12:00                 |
| Floor                      | Pale grey, shining, red lane through it                    | Warm wood, one colour per arm               | Green and cream tiles, some broken  | As now                         |
| Walls, light               | White, blue shade, cold light                              | White with leaf green, daylight             | Cream over dark green, yellow light | As now                         |
| Hero thing                 | A giant get-well bear in the main hall                     | The round desk                              | The long ward                       | The fish tank                  |
| The joke                   | A number machine that is at 412. You have 9                | "Fingers crossed" as a blessing at the desk | A sign: "Beds are for regulars"     | "We don't ask. You don't sue." |

- The small design `hospital`, where it stands, gets the plan of the park, without the low box.
- **Clothes:** medics as now, orange. Doctors a white coat, nurses teal, porters grey, patients a pale blue
  gown. So from above you see who is who.
- Names: one web search each, on 2026-12-25. Nothing with these names came up (S). No trademark check.

## 6. How a visit goes

### You wake up

| Second   | What you see                                                                                                    |
| -------- | --------------------------------------------------------------------------------------------------------------- |
| 0 to 5   | "Off to the hospital", as now. The picture moves to the hospital from above                                     |
| 5        | The roof goes away. You lie in the lowest free bed in Recovery. Health 100, no armour, no cash, your guns       |
| 5 to 6   | You sit up. **Touching the stick at once skips this**                                                           |
| 6        | You stand beside the bed, facing the way out. A nurse says one line: "Mind the step." The green line glows once |
| 6 to 10  | To the main hall. Drinks machine and chemist are on the way: you have no cash, so they are only a joke          |
| 10 to 14 | Outside. At the door: health bar, your friends on the map, "back to work"                                       |

- **Safe until you leave the bed, and 3 s after.** Nobody can wait beside it to get you again.
- Lost connection while in bed: you wake up in the same bed.
- The closest hospital can be on another island: two of the five have none (M).

### You come to be patched up

1. **0 s:** in through the waiting room. The triage desk is 9 m from the door.
2. **3 s:** at the desk: "Patch up: $40". Below 25 health the nurse waves you through and you pay later.
3. **4 to 8 s:** a free bay lights up, you walk there. No real queue: the number machine is a joke.
4. **8 to 18 s:** you lie down, 10 health a second, no armour. Get up when you like, and pay for what you got.

Now: a first aid kit from a chemist is $55 and works at once, stitches at the doctor $80 (M). So the hospital
is cheaper and slower. When you are chased, the bed is a risk. That is the choice we want.

### You visit a friend

- A friend who goes down for good shows on the map as a bed with their colour, for 10 s.
- Drive there and wait at the red lane: they come out, get in, and you go on. That is the real use.
- Inside you can sit on the edge of the bed, or push a trolley with your friend on it. Pushing is a toy, S.

### Several players at once

- **Which bed is whose:** the host keeps one small number per player, also for the treatment bays. All 8 down
  together? They wake up side by side.
- **Staff and patients** come from the seed, so they are the same on every device, as in shops (M).
- **Lift and locked doors:** the host, as in the hotel. On another floor you see a tag, not the person.

### The ambulances we have

- `rescue.ts` revives people on the street, so nobody needs a ride (M). **Keep that.**
- Start a rescue at the red lane when the hospital is within about 700 m by road and nobody looks. The search
  for a route goes no farther than that now (M). Else as now.
- One in three drives back to the red lane. The medics walk in through the big door with a trolley.
- The two parked ambulances are there to be taken. The big door opens for one: the hall is 6 to 11 m deep.
  Posts stop cars at the next door.
- Shooting inside: everybody runs, as in shops now. The desk stays closed for one minute.
- Who lies hurt inside a shop stays there for five minutes (M). In a hospital a nurse helps after 10 s.

---

# Part B. Fire station

## 7. Real ones, and in games

There is none on our map, but fire engines and firefighters exist: `brigade.ts` sends one to what burns (M).

| Part              | Real                                                                                                                     | Mark           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------- |
| Bay               | 5 x 15 m for each engine. Doors 4.3 x 4.3 m. Driving straight through is safer than backing in                           | S F4, V F1, F2 |
| Gear room         | Beside the bays, never in the living part. Dirty red zone, yellow between, clean green zone                              | V F1           |
| From red to green | A way of at least 1.8 m to walk your boots clean                                                                         | V F2           |
| Watch room        | 14 m², right beside the bays                                                                                             | V F3           |
| Beds              | 5.5 m² for each person. In one room or in small ones                                                                     | V F1, F3       |
| Pole              | One floor at most. One person at a time, a soft mat of 0.9 m below. Many knees were hurt, so some stations took them out | V F1, F5, S F4 |
| Drying            | A warm room of 6 m² or more, or a hose tower. Practice tower: 3 floors, 12 m high                                        | V F3           |
| Leaving           | Within 80 s for a fire, 60 s for somebody who is ill                                                                     | V F1           |

**In games:** GTA V has 7 stations, 3 with something inside. In one you walk into the garage and see two poles,
but the doors beside them are shut (S G14). In GTA IV one garage is open and nearly empty (S G14). In San Andreas
they only put a fire engine outside (V G19). **So everybody has seen the pole, and I found no game that lets you use it.** We
should: it costs little and everybody will do it twice.

## 8. Our plan: Slow Burn

Left the ground floor, 34 x 23 m. Right the floor above, 16 x 19 m, over the right part. `e` is an engine, `h`
hoses that hang to dry, `O` the pole. The other signs are those of the hospitals.

```text
#AAAAA#AAAAA#AAAAA#=======##DDD###    #==============#
#.................#.......#......#    #..............#
#.................=.CCCC..#......#    #...kkkk...kk..#
#.eee...eee...eee.=.......d....cc#    #...kkkk...kk..#
#.eee...eee...eee.#.......d......#    #..........kk..#
#.eee...eee...eee.####dd#######d##    #kkk...........#
#.eee...eee...eee.#.......#mm....#    #..............#
#.eee...eee...eee.d.......#......#    #######dd#######
#.eee...eee...eee.d.sssss.#......#    #bb.bb....bb.bb#
#.eee...eee...eee.#.......#mm..m.#    #..............#
#.eee...eee.......#.......#......#    #..............#
#.eee...eee.......#ssssss.#......#    #bb.bb....bb.bb#
#.................##dd#########dd#    #######dd#######
#.................#..............#    #............ww#
#.................d...SSSSSSSS...E    #...SSSSSSSS...#
#.................d.O.SSSSSSSS...E    #.O.SSSSSSSS...#
#ssss.............d...SSSSSSSS...#    #...SSSSSSSS...#
#...........ssss..#...SSSSSSSS...#    #...SSSSSSSS.ww#
##dd####EEE#######################    ################
#....#
#h.h.#
#hhhh#
######
```

- **Ground floor:** three bays, watch room with a window on the bays, visitors' hall, gear room, gym, foot of
  the pole, hose tower of 14 m high. **Above:** kitchen with one long table, 8 beds, washing, the hole.
- **Ways out:** street door, side door, back door, three big doors. The pole goes down only, the stairs both ways.
- **Size:** 1 bay (18 x 20) in a village to 4 bays (40 x 23) downtown. Bays are 6 m apart, the rest stays.
- **Who:** 6, day and night. 08:00 cleaning the engine, 12:00 and 18:00 all at the table, 23:00 to 07:00 in bed.
- **Alarm:** a bell, lights on, six people slide down one by one, 1 s apart. The door opens, the engine leaves after
  12 s. Real ones take 80 s, but nobody wants to wait for that.
- **Look:** dark red brick, cream inside, chequered floor in the bays, brass pole. Hero from above: three red
  engines side by side behind glass doors. The joke: the watch room has a sofa and a fish tank of its own.
- **On the map (M: 0 now):** a new place in `places.ts`, 1 for each island with a city, on a main road, a building of 34 x 23 m
  or more. The three police stations stand in buildings of 37 to 62 m wide, so there is room. Size M.

---

# Part C. Town hall and court

## 9. Real ones, and in games

| Part                  | Real                                                                                             | Mark     |
| --------------------- | ------------------------------------------------------------------------------------------------ | -------- |
| Town hall, order      | Hall and counters first, departments behind, mayor and archive at the back or upstairs           | S T1     |
| Counters              | Waiting 30 m², registry for 4 people 24, archive that cannot burn 25. From student work, so weak | S T1     |
| Council chamber       | About 2 m² for each seat. The public looks down on the council                                   | S T1     |
| Wedding room          | In a Danish one straight from the main stairs                                                    | S T2     |
| Court, **three ways** | Public, judges and staff, prisoners. They never cross. They only meet in the court room          | V C1, C2 |
| Court room            | 223 m² for a big one, 167 for a small one, 4.9 m high. 65 to 85 seats for the public             | V C1     |
| Jury                  | 12, and 2 to 6 spare ones. Their own room is 32 m²                                               | V C1     |
| Gate                  | Space before the metal gate. The hall where people wait lies behind it                           | V C1     |
| Cells                 | Between two court rooms, with a lift of their own from the cells below                           | V C2     |

**In games:** the town halls and courts of GTA IV and V are closed (S G15). In V somebody got in by a glitch and found an
empty shell. So nobody to learn from, and nothing players expect.

## 10. Our plans

Left the town hall, right the court. Both 48 x 29 m. Same signs.

```text
#####################DDDDDD#####################    #===============#####DDDDDD####===============##
#p..........p.#..................#.............#    #................#............#................#
#.............#p................p#.............#    #.CC......cc.....d............d................#
#....CCCC.....#.....mm...........#.CCCCC...ssss#    #................d............d..kk..kk..kk....#
#.............#..................#.............#    #................#CCC.mm.mm.CC#................#
#.............#..cccc......cccc..#.............#    #.ssssss..cc.....#CCC.mm.mm.CC#................#
#.............d..................d.............#    #................#............#..CCCCCC........#
E.............d..cccc......cccc..d.............#    #................#............#................#
E.cccc..cccc..d..................d.cc.cc.......#    ##################.c........c.##################
#.............#..................#.............#    #................#.c........c.#................#
#.cccc..cccc..#..................#.............#    #.ccccc..ccccc...#.c........c.#...ccccc..ccccc.#
#.............#ddCCCCCCCCCCCCCCdd#.............#    #................d............d................#
#.cccc..cccc..#..................#.ssss..ssss..#    #.ccccc..ccccc...d............d...ccccc..ccccc.#
#.............#..................#.............#    #................d............d................#
#.cccc..cccc..#.CC..CC..CC..CC...#.............#    #.ccccc..ccccc...#.c........c.#...ccccc..ccccc.#
#.............#..................#.............#    #................#.c........c.#................#
######ddd######dd##############dd#####ddd#######    #................#............#................#
E..............................................E    #..CCC...CCC..cc.##############.cc..CCC...CCC..#
E..............................................E    #.............cc.#%%%%#%%%#%%%#.cc.............#
E..............................................E    #.............cc.#%%%%#%%%#%%%#.cc.............#
######xx########SSSSSSSSSSSS#ddd######xx########    #.C...........cc.##xx##xx##xx##.cc...........C.#
#%%%%%%%%%%%%%%#SSSSSSSSSSSS#LLL#%%%%%%%%%%%%%%#    #...CCCCCCC...cc.#............#.cc...CCCCCCC...#
#%%%%%%%%%%%%%%#SSSSSSSSSSSS#LLL#%%%%%%%%%%%%%%#    #................d............d................#
#%%%%%%%%%%%%%%#SSSSSSSSSSSS#LLL#%%%%%%%%%%%%%%#    #................#............#................#
#%%%%%%%%%%%%%%##################%%%%%%%%%%%%%%#    ###d###################dd###################d###
#%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%#    E..............................................E
#%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%#    E..............................................E
#%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%#    E..............................................E
################################################    ####################AAAAAA######################
```

|                | Town hall: "Hall of Few"                                                                 | Court: "The Benefit of Doubt"                                                  |
| -------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Ground floor   | Wedding room, hall with 14 m of counter, lost and found, stairs, archive (closed)        | Office, gate, coffee, two court rooms of 240 m², three cells between them      |
| Floor above    | Council chamber of 24 x 16 m in a half circle, mayor's room with a balcony over the door | Closed. Jury and judges                                                        |
| Ways out       | 4. The wedding room has its own, for who changes their mind                              | 4. Behind the judge a door leads to the staff corridor: that is the second one |
| Open           | 09:00 to 16:00. After that locked from outside, never from inside                        | 09:00 to 16:00                                                                 |
| People         | 20 wait, 5 windows, 1 is open. A wedding every 2 hours                                   | 1 judge, 12 jurors, 2 lawyers, 2 guards, 10 who watch, for each room           |
| Size           | 36 x 24 to 60 x 32: more counter, more chairs                                            | One court room: 30 x 26. Two: 48 x 29                                          |
| Look           | Sand stone, green copper roof, clock, red carpet on the stairs                           | Grey stone, six pillars, wide steps, dark wood inside                          |
| Hero           | The queue between ropes before one open window                                           | The judge's bench at the end of the room                                       |
| Joke           | Four windows say "back in 5 minutes". The dust says otherwise                            | A sign with days since the last fair trial                                     |
| Now, no police | Take a number. Marry a friend: rice, bells, a photo                                      | Sit down and watch. A judge knocks, everybody stands up                        |

**On the map (M: both 0 now):** a block of their own, as a hospital gets in `campus.ts`. Each needs about 62 x 50 m, the
same as the smallest tower hospital. One of each, downtown on the main island. A new style, a design with parts, colours
in `art.ts`, a wish in the list, a test, and the generator version goes up, so do them together. Size M.
The names of this part and of the fire station were **not** looked up.

## 11. What else belongs here

| Building       | On the map (M)      | Advice                                                                                   | Size |
| -------------- | ------------------- | ---------------------------------------------------------------------------------------- | ---- |
| Evening school | 14 plots of schools | **Yes, next.** Adults only: welding, dancing, a skeleton. Corridor with rooms, as a ward | M    |
| Library        | 3, as a landmark    | Yes. One room under a dome. Everybody says "ssh"                                         | S    |
| Church         | 5                   | Yes. One hall, a bell to ring                                                            | S    |
| Museum         | 0, but 12 galleries | Later, with police and loot: it wants a heist                                            | M    |
| Swimming pool  | 0                   | Later. Fun, but new water rules inside                                                   | M    |
| Prison         | 0                   | Last. Empty without arrests                                                              | L    |

---

# Part D. Building it

## 12. What it prepares for, without building it now

| Later                | What to do now                                                                               | What it becomes                                                                          |
| -------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Police at the bed    | Recovery has a chair beside the door                                                         | Went down with heat 4 or more? An officer sits there and sleeps. Walk past, or wake them |
| Stealing medicine    | A locked medicine room in every hospital, with a door that can be kicked in, as in the hotel | Kits worth cash. Alarm after 10 s                                                        |
| Hiding in a bed      | Beds can be lain in                                                                          | Under the blanket nobody finds you, unless they saw you get in                           |
| A doctor's coat      | Coats hang in the washing room                                                               | Opens every `x` door, until you run                                                      |
| Taking a fire engine | The three engines are real vehicles, not scenery                                             | Free to take. The crew runs after you, and the next fire is not put out                  |
| False alarm          | A red box on the wall of every public building                                               | Empties it in 20 s, and an engine comes                                                  |
| After an arrest      | The court has three cells and a back door for a van                                          | A fine or a trial. Friends can wait at the van                                           |

## 13. New furniture

`ThingName` has these already (M): `bed`, `chairs`, `screen`, `desk`, `pills`, `lockers`, `drinks`, `coffee`, `toilet`,
`shower`, `sofa`, `plant`, `aquarium`, `bear`, `tvwall`, `shelf`, `longtable`, `kitchen`, `trainer`, `rope`, `podium`, `books`, `cage`,
`cleancart`. The bed is a flat couch of 2 x 1 m: fine for a bay, not for a ward.

| New thing (length x depth x height)                   | For           | Size | New thing                                        | For          | Size |
| ----------------------------------------------------- | ------------- | ---- | ------------------------------------------------ | ------------ | ---- |
| **Hospital bed** 2.5 x 1 x 1, rails, coloured blanket | Hospital      | S    | **Pole** 1 x 1 x 3.5, brass, with a hole above   | Fire         | S    |
| **Trolley** 2 x 1 x 0.9, wheels                       | Hospital      | S    | Gear rack 2 x 0.5 x 2, coats, helmets, boots     | Fire         | S    |
| Drip and monitor 0.5 x 0.5 x 1.8                      | Hospital      | S    | Hose rack 2 x 0.5 x 2                            | Fire         | S    |
| **Curtain** 3 x 0.5 x 2, blue, open or closed         | Hospital      | S    | Hanging hoses 1 x 1 x 6                          | Fire         | S    |
| **Scanner** 2.5 x 2 x 2, a doughnut                   | Tower, cross  | S    | Bunk 2 x 1 x 1.7                                 | Fire, hostel | S    |
| Lamp on an arm 1 x 1 x 2.2                            | Resuscitation | S    | Number machine 0.5 x 0.5 x 1.3                   | Town hall    | S    |
| Wheelchair 1 x 1 x 1                                  | Hospital      | S    | Bench 3 x 1 x 0.9                                | Hall, court  | S    |
| Medicine cart 1 x 0.5 x 1                             | Hospital      | S    | Flower arch 2 x 1 x 2.4                          | Wedding      | S    |
| Washbasin 1 x 0.5 x 1                                 | All           | S    | **Judge's bench** 5 x 1.5 x 1.5, a step higher   | Court        | S    |
| Paint on the floor: lines, cross, arrows              | All           | S    | Metal gate 1.5 x 1 x 2.2, and a belt 3 x 1 x 1.3 | Court, bank  | S    |

20 things. The nurse station, the round desk and the counters are `counters` in a shop's own colour, as in the hotel (M).

## 14. Plan

| Step | What                                                                                                                                                          | Size | You see                            |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ---------------------------------- |
| 1    | **A reader for text plans:** lines of text become walls, doors, closed parts, tills and things. A test walks every plan. Banks and police stations can use it | M    | Nothing yet                        |
| 2    | The park hospital, ground floor: 8 new things, staff, patients, four ways out                                                                                 | M    | You walk into a hospital           |
| 3    | Wake up in a bed, green line, 3 s safe                                                                                                                        | S    | The first thing after every defeat |
| 4    | The tower and the cross, ground floor. The clinic                                                                                                             | M    | Three hospitals that differ        |
| 5    | Patched up for money, the number machine                                                                                                                      | S    | A reason to walk in                |
| 6    | The ward: stairs, one lift, as in the hotel                                                                                                                   | M    | Visit somebody, look out           |
| 7    | Ambulances that start and end at the red lane, trolleys through the door                                                                                      | S    | Life at the bay                    |
| 8    | Fire station: on the map, inside, the pole, the alarm                                                                                                         | M    | Slide down                         |
| 9    | Town hall and court: the outside, together, with one new generator version                                                                                    | M    | A square you know from the air     |
| 10   | Their insides                                                                                                                                                 | M    | Marry a friend                     |

**After step 3 and after step 8 show a link to play.** What the code needs (M, read, not tried):

- `hotelsite.ts` and `hotel.ts` are the example: a `Site` with a part of the building, floors as `Unit`, `dark` for closed parts,
  `locks` for doors, `stairs`, one `cabin`. There is one lift per floor in the code, so the second is scenery.
- A cross is not a rectangle. Its four corners and the porch of the park must count as outside. `others` in
  `Halls` does that for the shops of a hotel. A door in an inner corner is new: `within()` measures to the edge of the rectangle.
- The largest ground floor is 96 x 34 m: about 13,000 squares of half a metre. The largest mall has 33,800.
- Things inside do not stand in the save. Only who lies where, and which door was kicked in.

## Questions for the owner

| #   | Question                               | Options                                                                                             | My advice                           |
| --- | -------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------- |
| 1   | After you wake up, must you walk out?  | a. Always, 8 s at most. b. A button takes you outside at once. c. Stay on the pavement, as now      | a. It fits row 222, and it is short |
| 2   | What do you wear when you wake up?     | a. Your own clothes and a plaster. b. A gown until you are outside. c. A gown until you buy clothes | a. Friends know you by your colour  |
| 3   | What does it cost to be patched up?    | a. $40 and 10 s in a bed. b. Free, but slower. c. The same as the chemist                           | a. Cheaper than a kit, but a risk   |
| 4   | A morgue, in a city where nobody dies? | a. As a joke: people snore in the drawers. b. A closed door with a sign. c. None                    | b now, a when missions need it      |
| 5   | Town hall and court: when?             | a. Outside now, inside with the police. b. Both at once. c. Only when there are police              | a                                   |

## What I could not check

- **Nothing was tried in the game.** Widths and seconds are calculated from the code, not felt on a phone.
- The fan wiki with the most about hospitals in GTA refuses robots, and so do the forum and one guide. I did not go around that.
  Those facts are S. The other wiki I read is old: some pages are from 2014 and 2015.
- **GTA VI:** the sites contradict each other. Somebody who plays it should look.
- GTA 1, GTA 2, Chinatown Wars, Watch Dogs and Mafia: nothing found.
- The British fire station guide with the bay of 5 x 15 m refused me (S). No height found for a hose tower: ours is a guess.
- Town halls: only weak sources. Kitchen, laundry, pharmacy, laboratory: not looked up.
- The guides are from Britain, Australia and America. The American court guide is of 2007, there may be a newer one.
- The plans at their smallest size were not drawn. Only the size in the drawing was checked.

## Sources

Read, whole or in part (V):
[R1, Australasian emergency unit, 2019](https://healthfacilityguidelines.com.au/sites/default/files/HPU_B.0300_7_1_0%201.pdf),
[R2, English emergency departments, 2013](https://www.england.nhs.uk/wp-content/uploads/2021/05/15_01final3_v3.pdf),
[R3, corridors, doors and lifts, 2013](https://www.england.nhs.uk/wp-content/uploads/2021/05/Health_Building_Note_00-04_-_Circulation_and_communication_spaces_-_updated_April_2013.pdf),
[R4, theatres, 2004](https://www.england.nhs.uk/wp-content/uploads/2021/05/HBN_26.pdf),
[R5, wards, 2009](https://www.england.nhs.uk/wp-content/uploads/2009/12/HBN_04-01_Final.pdf),
[R6, critical care, 2013](https://www.england.nhs.uk/wp-content/uploads/2021/05/HBN_04-02_Final.pdf),
[R7, mortuaries, 2023](https://www.england.nhs.uk/wp-content/uploads/2023/05/PRN00284-health-building-note-16-01-facilities-for-mortuaries-including-body-stores-and-post-mortem-services.pdf),
[R8, hospital helipads](https://nahfo.org/wp-content/uploads/2020/08/HospitalHeliPads.pdf),
[R9, inpatient unit, 2026](https://www.healthfacilityguidelines.com/ViewPDF/ViewIndexPDF/iHFG_part_b_inpatient_unit_general),
[F1, US Fire Administration](https://www.usfa.fema.gov/downloads/pdf/publications/design_of_fire_ems_stations.pdf),
[F2, US military fire stations, 2019](https://nibs-s3-wbdg3-production.s3.us-east-1.amazonaws.com/FFC/DOD/UFC/ARCHIVES/ufc_4_730_10_2019.pdf),
[F3, British military fire stations, 1999](https://assets.publishing.service.gov.uk/media/5a7f5b2b40f0b62305b86a59/jsp_315_scale_12.pdf),
[F5, the pole](https://en.wikipedia.org/wiki/Fireman%27s_pole), [C2, Virginia courthouses](https://vacourts.gov/courts/vacourtfacility/complete.pdf),
[C1, US courts, 2007](https://www.uscourts.gov/sites/default/files/u.s._courts_design_guide_2007_0.pdf), [G1, hospitals in GTA](https://www.grandtheftwiki.com/Hospitals),
[G2, Schottler](https://www.grandtheftwiki.com/Schottler_Medical_Center), [G3, Westdyke](https://www.grandtheftwiki.com/Westdyke_Memorial_Hospital),
[G4, Pillbox Hill](https://www.grandtheftwiki.com/Pillbox_Hill_Medical_Center), [G8, Hokkaido](https://en.wikipedia.org/wiki/Hokkaido_(Hitman)),
[G6, bad stealth levels](https://www.svg.com/105385/terrible-stealth-sections-forced-otherwise-great-games/),
[G10, Two Point layouts](https://www.thegamer.com/two-point-hospital-best-most-profitable-layouts/),
[G11, the morgue mod](https://www.gta5-mods.com/gl/scripts/new-respawns-escape-the-police-station-morgue),
[G12, hospital script for servers](https://qbcore.org/docs/qbcore-resources/qb-ambulancejob),
[G13, GTA VI, November 2026](https://bloxodes.com/articles/gta-6-enterable-buildings),
[G19, fire stations in San Andreas](https://www.grandtheftwiki.com/San_Andreas_Fire_Department).

Search summary only (S):
R10: [types of hospitals](https://www.studiomatrx.org/students/healthcare-and-hospital-design/hospital-planning-models),
[F4, West Sussex](https://westsussex.moderngov.co.uk/documents/s29570/CSFR03_21_22_Appendix%201%20THE%20ORANGE%20GUIDE_Fire%20Stations.pdf),
T1: [collection](https://pdfcoffee.com/city-halls-and-townhalls-research-pdf-free.html) and
[student matrix](https://www.studocu.com/ph/document/bicol-university/bs-architecture/city-hall-complete-space-requirements-planning-matrix/141678185),
[T2, Søllerød](http://danishdesignreview.com/civic/2016/5/14/sllerd-town-hall), [G5](https://gta.fandom.com/wiki/Pillbox_Hill_Medical_Center),
[G7](https://saintsrow.fandom.com/wiki/Stilwater_Memorial_Hospital), G9: [Intensive Care](https://www.gamesradar.com/sleeping-dogs-story-missions-guide/),
G10: [more tips](https://www.gamesradar.com/two-point-hospital-tips/), G13: [the other site](https://gmtreks.com/gta6/page/01M862BHFMFKT8CR1YFFF39BDR),
G14: [Davis](https://gta.fandom.com/wiki/Davis_Fire_Station), [Tudor](https://gta.fandom.com/wiki/Tudor_Fire_Station), [map](https://gtalens.com/map/fire-stations),
G15: [Los Santos](https://gta.fandom.com/wiki/Los_Santos_City_Hall_(HD_Universe)), [Liberty City](https://gta.fandom.com/wiki/City_Hall_Building),
[Davis court](https://wiki.sportskeeda.com/gta/davis-courts-building-in-gta-5), [G16](https://gta.fandom.com/wiki/Dead_Man_Walking),
[G17, waking up inside in IV](https://www.gtagaming.com/hospital-wakeup-fix-f29599.html),
[G18, a car in the door](https://www.igrandtheftauto.com/guide/gtaiv/block-police-from-the-schottler-medical-center/).
