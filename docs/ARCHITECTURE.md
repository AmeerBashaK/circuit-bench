# Architecture

Circuit Bench is a single-page React app built with Vite. It has no server: everything, including the circuit solvers and the sketch runtime, runs in the browser. The Windows and Android apps wrap the same built files (see [BUILDING.md](BUILDING.md)).

## Files

```
src/
  main.jsx           Entry point: fonts, Monohud styles, mounts <App>
  App.jsx            Shell: header, mode tabs, Simulator and Missions panels, Settings, Inspector
  app.css            All layout and styling (Monohud provides the base components)
  engine.js          Simulator and Missions bench: parts, solver, canvas drawing, editing, undo
  blocks.js          Multi-pin parts: potentiometer, 4-leg RGB LED, sensor modules, 555 timer, 74HC logic chips, TT motor, L298N
  sound.js           Buzzer sound shared by both benches
  models.js          Device models shared by both solvers (diode/LED, transistor, LED colours)
  missions.js        The 150 levels, goal checks, truth-table and sequence tests, endless levels
  projectFile.js     Saving and opening .cbench project files
  platform.js        Desktop vs touch behaviour switch
  ide/
    IDE.jsx          Maker IDE: toolbar, code editor, wiring bench, parts panel, serial monitor
    boards.js        Boards, parts, the netlist, starter layouts and pin naming
    bench.js         Wiring bench canvas: drawing, dragging, wiring, selection, failure effects
    router.js        Automatic wire routing (A* on a grid, right angles only)
    circuit.js       Electrical solver for the Maker bench, board power and pin damage
    cpp.js           Arduino C++ to JavaScript translator (preprocessor, types, C maths), line for line
    runtime.js       The simulated board: core functions, display, libraries, EEPROM, sound hooks
    lint.js          Beginner code checker and friendly error messages
    highlight.js     Syntax colouring for the code editor
    examples.js      Example sketches and the circuits they need
    lessons.js       The nine failure lessons
packaging/
  copy-web.mjs       Copies the built site into the desktop or Android project
  desktop/           Electron wrapper for the Windows EXE
  android/           Capacitor wrapper for the Android APK
  icon/              App icon and the script that draws it
```

## Simulator and Missions: `engine.js`

`createBench(canvas, …)` returns one bench object used by both the Simulator and Missions.

- **Parts** are plain objects with a type, two end points on the grid (a transistor has one point and a rotation), properties such as resistance or colour, and live values (current, power, stress, heat).
- **Topology:** every terminal on the same grid point is one node. A wire is split wherever another terminal lands on it, so a wire passing over a junction connects to it. Wires are low-resistance parts in the solver, not merged nodes.
- **Solver:** modified nodal analysis. Each step builds the conductance matrix, stamps every part, and solves it with LU decomposition. Diodes, LEDs and transistors are non-linear, so the step repeats (Newton-Raphson, with voltage limiting) until it converges. If a step does not converge (fast switching in an astable, say) it is retried as four shorter steps, up to three levels deep. Capacitors use backward Euler. Ground is the minus end of the first source.
- **Chips:** `blocks.js` parts have named pins and their own `stamp` and `post` hooks. Chip outputs are Norton sources (a 25 Ω driver for the 74HC gates). A gate reads an input as HIGH above half its supply, and has a 1 MΩ leak so an open input settles LOW. The 555 compares THR and TRIG against CTRL (2/3 of VCC through its divider) and keeps its flip-flop state between steps; OUT and DIS follow it.
- **TT gear motor:** a 6 Ω winding in series with a back-EMF of k·ω at the output shaft. Torque k·I drives a small inertia against gearbox friction and the load you set, so it spins up in about 0.15 s, gives about 200 RPM at 6 V with no load, slows under load and stalls at about 1 A. Over 9 V, or a long hard stall, burns the winding.
- **L298N:** the real truth table per channel (EN HIGH and IN1 ≠ IN2 runs, IN1 = IN2 brakes, EN LOW coasts), logic HIGH above 2.3 V, about 2 V lost in the bipolar bridge, the onboard 5 V regulator (which needs about 7 V on 12V), the ENA/ENB and 5V jumpers, and a 2 A per channel limit. In the Maker IDE, PWM on ENA sets the motor's speed.
- **Multimeter:** volts is 10 MΩ across the probes, amps is 0.05 Ω in series (fuse at 10 A), ohms drives 1 mA from a 1 V source and reads the drop. It does not count as a part in missions.
- **Wire hops:** after building the topology, every pair of wires that crosses mid-span (with no terminal there) is listed; the later wire is drawn with a hop over the earlier one.
- **Stress and failure:** every part compares its current or power against its rating. Above the rating, heat builds up over time; when it reaches the limit the part fails, its effect plays (sparks, smoke, a flash, a shake) and the solver treats it as open.
- **Editing:** tools for each part, select, pan and delete; group selection with a box or Shift + click; copy, paste and duplicate; undo and redo as snapshots of the layout. The open bench is saved to `localStorage` after every change.
- **Missions API:** `load(setup, { allowed })` places a level's locked parts and limits the toolbox; `setInput`, `voltageAt` and `wiredTogether` let the truth-table test flip input switches and read outputs.

## Missions: `missions.js`

Each level has a brief, a hint, the parts allowed, a `setup` that places locked parts, and either goals (checked every frame in `App.jsx`, all true for `hold` seconds) or a `logic` block (checked by `truthTest`; a `logic.sequence` runs a timed sequence test instead, which can also measure blink rate and duty cycle with `blinkStats`). Each also carries a hidden `solution`, which the level test builds to prove it can be won. Progress is stored in `localStorage` under `cbh-unlocked`. See [MISSIONS.md](MISSIONS.md).

## Maker IDE

### Layout and netlist: `boards.js`

A layout is plain data: the board, the parts with their positions, and the wires as pairs of pin keys (`"part-id:PIN"`). `netlist(layout)` joins pins into nets with union-find, adding the links a real board has inside it (all GND pins, both pins that share a GPIO, every hole on a power rail strip). It reports which parts are powered, which GPIOs each part pin reaches, and whether power is shorted to GND.

Every part except a board or a power rail can be turned in quarter turns (`rot` 0 to 3): `pinsOf` and `size` turn the pin positions, their sides and the footprint, and the bench draws the part upright and turns the canvas to match.

`defaultLayout(board, parts)` builds a starter bench: the board, a power rail, and each part powered from the rail and wired to the board's default pin for its role. `sketchPins` reads the wiring back as pin names, so example sketches always use the pins that are actually wired.

### Wiring bench: `bench.js` and `router.js`

The bench draws the board, parts and wires on a canvas with a pan and zoom camera. Wires are routed by `router.js`: an A* search on the grid that only moves in straight lines, turns at right angles, avoids parts, and never lets two wires share a segment (crossing is allowed, and drawn with a hop). A wire never turns on top of another wire, never passes through another wire's corner, and keeps off the point just in front of another wire's pin, so a corner never looks like a joint. Wires that only fit by bending these rules are routed again first, in a new order. Routes are cached per layout, and a dragged part changes the layout once per grid step, so wires keep the same full routing while you drag as after you drop. When a part is turned, `placeTurned` tries spots around it and keeps the one where its wires route cheapest without clashing with other parts or pushing existing wires aside. The bench handles dragging parts and groups, drawing and re-pinning wires, box selection, using selected parts (clicking a switch, scrolling a knob), and the failure effects.

### Electrical solver: `circuit.js`

The same nodal analysis as the Simulator, run on the netlist. Board power pins and GPIO outputs are voltage sources with a small internal resistance; `INPUT_PULLUP` is a 45 kΩ pull-up; sensors drive their outputs from their settings. The 555 and the logic chips reuse the Simulator's `blocks.js` models through a small adapter, so both benches behave the same. `digitalRead` and `analogRead` read the real node voltage, so a floating pin or a weak divider behaves like the real thing. The board also has limits: a GPIO carrying too much current is warned about and then dies, and a supply short trips the board like a fuse until the short is removed.

### Translator: `cpp.js`

`translate()` turns an Arduino sketch into async JavaScript in passes, and every pass keeps the number of lines, so an error points at the student's own line:

1. **Mask** strings, chars and comments, so later passes never touch their contents.
2. **Preprocessor:** `#include` (checked against the libraries the simulator has), `#define` constants and function-like macros, `#ifdef` / `#if` / `#else` with the board's own defines (`ESP32`, `__AVR__` …), and `\` line joins.
3. **Types:** `enum` and `enum class`, `struct` and `class` (fields with defaults, constructors with initializer lists, methods, inheritance, methods written outside the class), `typedef` and `using`.
4. **Functions and declarations:** prototypes are dropped; functions become `async`; static locals move to globals of their own; every declaration gets a C default (0, "", false), arrays of any shape are filled, `char` arrays and `char*` become char buffers, objects of library classes (`Adafruit_SSD1306`, U8g2, `Servo`, `DHT`, `NewPing`, `Preferences`) come from the runtime.
5. **C semantics:** integer division (`7 / 2` is 3), casts (`(int)`, `int()`, `(byte)`), wrap-around on narrow types (a `byte` at 256 is 0, an Uno `int` at 32768 is −32768), `char` as a number that prints as a letter, floats that print with two decimals, Arduino `String` methods that change the string in place.
6. **Waiting and loops:** `delay`, the sketch's own functions and methods, and library calls that take real time (sending a display frame) are awaited; every `while`, `for` and `do` loop yields to the page, so `while (true);` never freezes the browser.

What it cannot run is refused at Upload with the line and a plain reason: `goto`, templates, unions, lambdas, function pointers, reference parameters to numbers, FreeRTOS tasks, network libraries and libraries for parts the bench does not have.

### Board runtime: `runtime.js`

`createRuntime()` runs the translation against the simulated board: pins, ADC and its resolution, PWM (`analogWrite`, ESP32 `ledc` in both the core 2 and core 3 forms, `dacWrite`), `tone` / `noTone` (the IDE plays the pitch), interrupts (polled for edges), `pulseIn`, `shiftOut`, `millis`, `Serial` (with baud-rate mismatch shown as garbled text, `parseInt`, `readStringUntil`, `serialEvent`), `Wire` (an I2C scan finds the display), EEPROM and `Preferences` (kept in the browser, like flash), `ESP.restart()`, C string and maths functions, and `sprintf` (which prints `?` for `%f` on AVR boards, like the real library).

The display is a 1-bit framebuffer with the Adafruit GFX drawing routines (lines, circles, triangles, rounded rectangles, bitmaps, the classic 5×7 font, rotation, inversion, scrolling) and a U8g2 front end on the same panel. Sending a frame takes as long as the real I2C bus (about 24 ms at 400 kHz), which sets a game's frame rate.

### Tests: `tests/`

`node tests/run-simulator.mjs` builds every mission from its hidden reference solution and checks it is won, and checks the motor and L298N in real circuits. `node tests/run-ide-parts.mjs` drives the Maker IDE motor rig on three boards. `node tests/run-sketches.mjs` runs about sixty sketches (language features, official Arduino examples, each library) through the real translator and runtime and checks their serial output against what a real board prints. `node tests/run-examples.mjs` runs every built-in example and lesson on every board, and checks that each board's default pins exist and every example's wires route. Run both after changing `cpp.js` or `runtime.js`.

### Code checking and colouring: `lint.js` and `highlight.js`

Before upload, `lintSketch` reads the original source and reports beginner mistakes with exact line numbers, then runs the real translator so anything the simulator cannot run is reported too: missing semicolons, unmatched or unclosed brackets, unclosed quotes, wrong capital letters on known names (`digitalwrite`), a missing `setup` or `loop`, and warnings for `=` inside a condition or a stray `;` after `if (...)`. `friendlyError` rewrites runtime errors in plain words.

`highlight.js` splits the sketch into tokens (comments, strings, numbers, `#` lines, keywords, types, Arduino functions, objects, constants, the student's own functions, variables, operators and punctuation). The editor draws them in colour on a layer under a transparent textarea, so typing, selection and undo stay native.

## Project files: `projectFile.js`

A `.cbench` file is JSON:

```json
{ "app": "circuit-bench", "version": 1, "kind": "maker", "saved": "…", "layout": { … }, "code": "…" }
```

`kind` is `simulator` (with a `circuit` array of parts) or `maker` (with `layout` and `code`). Files can come from anywhere, so opening one checks every part, point and wire before it touches the bench, and refuses files from the other mode, from a newer version, or that are damaged. Opening a file is a single undo step.

## Desktop and touch: `platform.js`

`touchUI` is true inside the Android app (Capacitor) or on a touch-first screen. Touch gets separate **Select** and **Pan** tools (there is no Shift key), two-finger pan and pinch zoom, a fixed-height code editor that scrolls inside itself, and in the Maker IDE a swipeable carousel (`Carousel` in `IDE.jsx`) with the wiring bench on one slide and the display stacked over the serial monitor on the other. The desktop keeps drag-to-pan and Shift + drag to box-select.

## Adding things

- **A Simulator part:** add it to `TYPES` and `TOOLS` in `engine.js`, stamp it in the solver, compute its current and stress, and draw it.
- **A Maker part:** add it to `PARTS` in `boards.js` (size, pins, starting settings) and to `MODULES` or `COMPONENTS`; stamp it in `circuit.js` if it is electrical; draw it in `bench.js`; add its controls in the parts panel in `IDE.jsx`; and add any library calls it needs to `runtime.js` (and their names to `SKETCH_NAMES` so the checker knows them). A library that needs a new part goes from `NO_PART` to `SUPPORTED_LIBS` in `cpp.js`.
- **A board:** add a function in `boards.js` that lists its pins in order around the board with their GPIO numbers, ADC pins, I2C pins, onboard LED, logic voltage and default pins for each part role, then add it to `BOARDS`.
- **An example:** add an entry to `SKETCHES` in `examples.js` with the parts it needs and the code, using `{{NAME}}` placeholders for pins (filled from the wiring by `sketchPins`).
- **A level:** see [MISSIONS.md](MISSIONS.md).
