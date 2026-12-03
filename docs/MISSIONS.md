# Missions

Missions teach electronics in small steps. Each level adds one new idea to what the previous levels taught, so a student who clears the first fifty can build logic gates, and then a full adder, from nothing but resistors, diodes and transistors. The next fifty teach sensors, ending with real projects.

## How a level works

Every level places some locked parts on the bench (marked with a ◆), limits which parts can be added, and states a goal.

- **Goal levels** list conditions the live circuit must meet, such as "LED1 between 12 and 18 mA" or "No part above its rating". All of them must stay true together for a few seconds of simulated time. If a part burns out, the level fails; **Repair parts** fixes it without restarting.
- **Truth-table levels** (the two switch levels, the Logic chapter and most sensor levels) have input switches and output meters. Press **Test gate** and the game sets every input combination in turn, lets the circuit settle and reads each output. An output counts as HIGH at 3.0 V or more and LOW at 1.5 V or less, so a gate must be clearly one or the other. Some levels also limit which parts may be used (for example "no transistors"), and wiring an output straight to an input is not allowed.

Clearing a level unlocks the next one. Levels cannot be skipped, but any cleared level can be replayed. After a clear, the player can **keep tinkering** with the working circuit or move on. **Restart** can be undone with Ctrl + Z.

Every hand-made level has a hidden reference solution in `src/missions.js`. A test builds each solution in the real simulator and checks it passes, so every level is proven to be winnable.

## The levels

### Basics (1 to 6)

| # | Level | What it teaches |
| --- | --- | --- |
| 1 | Close the loop | Current needs a complete loop |
| 2 | First light | An LED needs a series resistor |
| 3 | Flip the switch | A switch goes in series with what it controls |
| 4 | Push to light | A push button is a switch that springs back |
| 5 | Dial it in | Current ≈ (supply − LED voltage) ÷ R |
| 6 | Two in series | Resistors in a row add up |

### Resistors (7 to 12)

| # | Level | What it teaches |
| --- | --- | --- |
| 7 | Side by side | Resistors in parallel share the current |
| 8 | Halfway there | A voltage divider |
| 9 | Power for a chip | Choosing divider values for 3.3 V |
| 10 | Bright and dim | Each LED gets its own resistor |
| 11 | Power budget | Spreading power across resistors |
| 12 | Odd value | Combining series and parallel |

### LEDs (13 to 18)

| # | Level | What it teaches |
| --- | --- | --- |
| 13 | Two in a row | LEDs in series share one current |
| 14 | Three at once | Parallel LED branches |
| 15 | Rainbow rail | Different colours drop different voltages |
| 16 | Both switches | Switches in series behave like AND (truth table) |
| 17 | Either switch | Switches in parallel behave like OR (truth table) |
| 18 | The gauntlet | Keeping every part well under its rating |

### Diodes and capacitors (19 to 24)

| # | Level | What it teaches |
| --- | --- | --- |
| 19 | One way only | A diode passes current in one direction |
| 20 | Drop with diodes | Each diode drops about 0.7 V |
| 21 | Charge up | A capacitor stores charge |
| 22 | Afterglow | A capacitor keeps an LED lit after power is cut |
| 23 | Tame the AC | Rectifying and smoothing AC to light an LED |
| 24 | Make DC from AC | A simple power supply |

### Transistors (25 to 30)

| # | Level | What it teaches |
| --- | --- | --- |
| 25 | Small current, big light | A transistor switches a large current with a small one |
| 26 | Gain | Collector current is about 100 times the base current |
| 27 | Two lights, one switch | One transistor driving two loads |
| 28 | Super gain | Two transistors chained (Darlington) |
| 29 | Delay off | A capacitor on the base keeps the transistor on |
| 30 | Heavy load | Switching a 24 V string safely |

### Logic (31 to 50)

All checked with a truth table.

| # | Level | What it teaches |
| --- | --- | --- |
| 31 | Transistor switch | A buffer: the output follows the input |
| 32 | NOT gate | An inverter |
| 33 | Double NOT | Two inversions cancel out |
| 34 | OR gate from diodes | Diode logic |
| 35 | AND gate from diodes | Diode logic with a pull-up |
| 36 | Three-way OR | More inputs |
| 37 | Three-way AND | More inputs |
| 38 | NOR gate | Transistors in parallel under one pull-up |
| 39 | NAND gate | Transistors stacked in series |
| 40 | Three-way NOR | Three in parallel |
| 41 | Three-way NAND | Three in series |
| 42 | AND gate from transistors | NAND followed by NOT |
| 43 | OR gate from transistors | NOR followed by NOT |
| 44 | A but not B | Combining a NOT with an AND |
| 45 | XOR gate | "A or B" and "not both" |
| 46 | Same or different | XNOR: an XOR followed by a NOT |
| 47 | Majority vote | At least two of three inputs |
| 48 | Half adder | Sum (XOR) and carry (AND) |
| 49 | Selector | A 2-to-1 multiplexer |
| 50 | Full adder | Adding three bits: A + B + carry in |

### Sensor basics (51 to 58)

| # | Level | What it teaches |
| --- | --- | --- |
| 51 | Wake the sensor | A module needs VCC and GND |
| 52 | Motion light | A PIR's OUT pin can drive an LED |
| 53 | Touch lamp | A touch sensor works the same way |
| 54 | Upside down | Active LOW: the IR sensor sinks current when it sees something |
| 55 | Five volts only | Dropping 9 V to 5 V for a module |
| 56 | Two sensors, two lights | Two circuits on one supply |
| 57 | Motion buzzer | Driving an active buzzer |
| 58 | Gas alarm | The MQ-2's active-LOW digital output |

### Analog sensors (59 to 68)

| # | Level | What it teaches |
| --- | --- | --- |
| 59 | Read the knob | A potentiometer is a divider you can turn |
| 60 | Light meter | An analog output gives a voltage |
| 61 | Photoresistor divider | Bright light pulls the middle point up |
| 62 | Dark detector | Flip the divider to sense darkness |
| 63 | Thirsty plant | The soil sensor reads higher when dry |
| 64 | Gas level | The MQ-2's analog output |
| 65 | Dimmer | A potentiometer as a variable resistor |
| 66 | How far? | Ultrasonic pulse width grows with distance |
| 67 | Hot or cold | A thermistor divider |
| 68 | Reading active LOW | Predicting an active-LOW pin |

### Sensors + transistors (69 to 78)

| # | Level | What it teaches |
| --- | --- | --- |
| 69 | Night light | A divider into a transistor switch |
| 70 | Daylight alarm | The same, switching the other way |
| 71 | Water me | A diode and a base pull-down set a clean switch-on point |
| 72 | Smoke fan | An analog gas level switching a load |
| 73 | Heat warning | Choosing the divider resistor |
| 74 | Frost warning | Sensing cold |
| 75 | Big load, small sensor | A transistor gives more current than a sensor can |
| 76 | Light and sound | One switch, two loads |
| 77 | All quiet | A NOT stage on a sensor |
| 78 | Path is clear | Flipping an active-LOW signal |

### Sensor logic (79 to 88)

| # | Level | What it teaches |
| --- | --- | --- |
| 79 | Either sensor | Diode OR |
| 80 | Both sensors | Diode AND |
| 81 | Night watch | Dark AND motion |
| 82 | Gas or heat | OR of two analog sensors |
| 83 | Disarm switch | Motion AND NOT touch |
| 84 | Three zones | Three-way OR with an inverted input |
| 85 | Doorbell | Two transistor stages |
| 86 | Two out of three | Majority vote |
| 87 | Hallway switch | XOR from two touch pads |
| 88 | All clear | NOR driving an LED |

### RGB LED (89 to 94)

| # | Level | What it teaches |
| --- | --- | --- |
| 89 | First colour | The 4-leg RGB LED and its common leg |
| 90 | White light | One resistor per colour |
| 91 | Colour switches | Switching colours on and off |
| 92 | Mix yellow | Mixing light |
| 93 | Fade the blue | A knob controls brightness |
| 94 | Sensor colours | Sensors choose the colour |

### Projects (95 to 100)

| # | Level | What it teaches |
| --- | --- | --- |
| 95 | Smart night lamp | Dark AND motion through a transistor |
| 96 | Plant guard | One sensor, a light and a buzzer |
| 97 | Kitchen safety | One output pin, two indicators |
| 98 | Parking sensor | Near and far on two lights |
| 99 | Home security | (Motion OR object) AND dark |
| 100 | Weather light | Temperature as colour |

### After level 100

Endless "Calibration" levels are generated from the level number: odd supply voltages, narrower current windows and lower stress ceilings each time.

## Adding a level

Levels live in `src/missions.js`, grouped into the chapter arrays `BASICS`, `RESISTORS`, `LEDS`, `DIODES`, `TRANSISTORS`, `LOGIC`, `SENSOR_BASICS`, `ANALOG`, `TRANSISTOR_SENSE`, `SENSOR_LOGIC`, `RGB_LEVELS` and `PROJECTS`. Sensor levels use `sensorLevel(...)` (truth-tested, with sensor inputs and LED, buzzer, RGB or meter outputs) or `sensorGoal(...)`. A goal level looks like this:

```js
{
  title: 'Dial it in',
  brief: 'Run the green LED at 12 to 18 mA from 9 V.',
  hint: 'Current ≈ (supply − LED voltage) ÷ R.',
  allowed: ['wire', 'resistor'],      // parts the player may add
  hold: 3,                            // seconds every goal must stay true
  setup: (add) => sourceAndLed(add, 9, 'green'),   // locked parts
  goals: [{ text: 'LED1 between 12 and 18 mA', test: (b) => leds(b).some((e) => inWindow(e, mA(12), mA(18))) }],
  solution: (add) => { R(add, P(-10, -4), P(8, -4), 450); home(add, P(8, 4)); },  // hidden proof
}
```

Logic levels use the `gate(...)` helper, which builds the standard bench (5 V supply, rails, input switches, output meters) and adds a `logic` block with the inputs, outputs, truth function and part limits.

Always give a new level a `solution` (and an `act` if the player has to press or flip something), then run the level test to prove it can be won.
