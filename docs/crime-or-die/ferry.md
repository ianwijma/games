# Crime or Die: the ferry

Rows 493 to 497. A fast ferry between two islands, for cars and for people on foot. After that an island that you only reach over water.

## Parts

| #   | Part                                                                                                 | State |
| --- | ---------------------------------------------------------------------------------------------------- | ----- |
| 1   | **The route:** two landings per city, where the ferry saves the most time compared with driving      | Next  |
| 2   | **The landings:** a ramp for cars, lanes to wait in, a hall for who comes on foot, and signs         | To do |
| 3   | **The ship:** a car deck with ramps at both ends, a section for passengers, and room for everybody   | To do |
| 4   | **The timetable:** where it is follows from the clock, and its deck carries people and cars          | To do |
| 5   | **The transit app:** a line of its own, with trips that use it, a board at the landing, and the wait | To do |
| 6   | **Other cars:** they drive on and off, and park. At least three places stay free for players         | To do |
| 7   | **Stealing it,** and what happens to who is on board, when it burns or sinks                         | To do |
| 8   | **An island of its own,** without a bridge: smugglers, a casino with a hotel, villas, a prison       | Later |

Parts 1 to 7 are one pull request. Part 8 is another one.

## What was measured

Eight cities, the best route of each. By car: 90 km/h on average, which is what a fast driver does. By ferry: with 40 seconds to get on and
off, and without waiting.

| City      | By car | Ferry at 36 km/h | At 65 km/h | At 90 km/h |
| --------- | ------ | ---------------- | ---------- | ---------- |
| Dusk City | 408 s  | Slower           | +11 s      | **+82 s**  |
| a         | 405 s  | Slower           | +156 s     | **+215 s** |
| b         | 325 s  | +5 s             | +47 s      | **+103 s** |
| c         | 618 s  | Slower           | +48 s      | **+187 s** |
| d         | 355 s  | +119 s           | +195 s     | **+226 s** |
| e         | 341 s  | Slower           | +39 s      | **+113 s** |
| f         | 466 s  | Slower           | +113 s     | **+200 s** |
| g         | 297 s  | Slower           | Slower     | **+37 s**  |

"+": so much faster than driving. The best route is another one for every speed, and the drive is that of the route at 90 km/h.

- **Waiting counts too.** With a ferry every two minutes somebody waits one minute on average, and then Dusk City and "g" gain hardly
  anything. So the timetable has to be short, or two ferries sail at the same time.
- **Every island has a bridge.** The map maker makes sure of that. The island of part 8 has to be added to the finished map, as the
  [harbours](boats.md#the-three-harbours-row-468) are, so old cities get it too and their map stays the same.
