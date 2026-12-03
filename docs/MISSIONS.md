# Missions

Missions teach electronics in small steps. Each level adds one new idea to what the previous levels taught, so a student who clears the first fifty can build logic gates, and then a full adder, from nothing but resistors, diodes and transistors. The next twenty-five move to real logic chips and the 555 timer, the twenty-five after that teach the astable multivibrator, and the last fifty teach sensors, ending with real projects.

## How a level works

Every level places some locked parts on the bench (marked with a ◆), limits which parts can be added, and states a goal.

- **Goal levels** list conditions the live circuit must meet, such as "LED1 between 12 and 18 mA" or "No part above its rating". All of them must stay true together for a few seconds of simulated time. If a part burns out, the level fails; **Repair parts** fixes it without restarting.
- **Truth-table levels** (the two switch levels, the Logic and Logic chips chapters and most sensor levels) have input switches and output meters. Press **Test gate** and the game sets every input combination in turn, lets the circuit settle and reads each output. An output counts as HIGH at 3.0 V or more and LOW at 1.5 V or less, so a gate must be clearly one or the other. Some levels also limit which parts may be used (for example "no transistors"), and wiring an output straight to an input is not allowed.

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

### Logic chips (51 to 75)

Real 74HC logic chips and the 555 timer. Every chip needs power on VCC and GND before it does anything, and each chip has its own pin layout, shown on the chip.

| # | Level | What it teaches |
| --- | --- | --- |
| 51 | Power the chip | A chip needs VCC and GND |
| 52 | An AND chip | One gate of a 74HC08 |
| 53 | An OR chip | Same pins, different chip (74HC32) |
| 54 | A NOT chip | The 74HC04's six inverters |
| 55 | A NAND chip | The 74HC00 |
| 56 | Read the datasheet | The 74HC02 has a different pin layout |
| 57 | An XOR chip | The 74HC86 |
| 58 | A chip lights an LED | A gate output can drive an LED |
| 59 | Three-input AND | Chaining two gates |
| 60 | Three-input OR | Chaining two gates |
| 61 | NAND as NOT | Tie both inputs together |
| 62 | AND from NANDs | NAND is universal |
| 63 | OR from NANDs | De Morgan with NANDs |
| 64 | NOR from NANDs | Building on the last level |
| 65 | XOR from NANDs | The classic four-NAND XOR |
| 66 | Half adder on chips | XOR and AND chips together |
| 67 | Full adder on chips | Three chips, three inputs |
| 68 | Majority on chips | At least two of three |
| 69 | Selector on chips | A 2-to-1 multiplexer |
| 70 | Equal? | XNOR: do A and B match? |
| 71 | Meet the 555 | Powering a 555 and tying RESET high |
| 72 | The 555 as a switch | TRIG below a third of VCC sets OUT high |
| 73 | One-shot timer | A monostable: one press, a 2 s pulse |
| 74 | Longer pulse | Pulse length = 1.1 × R × C |
| 75 | Stop it early | RESET ends the pulse |

Timing levels are checked with a sequence test: press **Run the test** and the game presses buttons and flips switches on a timeline, checking the outputs at each step.

### Astable multivibrator (76 to 100)

What an astable is: a circuit with no stable state, so it flips back and forth by itself. The chapter starts with how a capacitor charges through a resistor, builds the classic two-transistor flasher, then does the same job with a 555.

| # | Level | What it teaches |
| --- | --- | --- |
| 76 | Charging up | One time constant (R × C) reaches 63% |
| 77 | Twice as fast | Half the R × C, half the time |
| 78 | It remembers | A capacitor holds its charge |
| 79 | Delay on | A capacitor delays a transistor turning on |
| 80 | Delay off | A capacitor keeps a light on after release |
| 81 | The flasher | Two transistors switching each other: an astable |
| 82 | Taking turns | The two sides alternate |
| 83 | Slow it down | Bigger capacitors, slower blink |
| 84 | Speed it up | Smaller capacitors, faster blink |
| 85 | Long and short | Unequal sides give an uneven duty cycle |
| 86 | Astable beeper | An astable driving a buzzer |
| 87 | One light only | The other side still has to switch |
| 88 | Flasher on 9 V | Resistor values for a higher supply |
| 89 | The 555 flasher | The 555 astable: R1, R2 and C |
| 90 | Exactly once a second | f ≈ 1.44 ÷ ((R1 + 2·R2) × C) |
| 91 | Twice a second | Tuning the frequency |
| 92 | Very slow | A slow beacon |
| 93 | Even blink | Duty cycle close to 50% |
| 94 | Long flash | R1 much bigger than R2 |
| 95 | Short flash | A diode across R2 gets below 50% |
| 96 | Two lights, one output | One LED to +, one to ground |
| 97 | 555 beeper | A 555 driving a buzzer |
| 98 | On/off switch | Starting and stopping through RESET |
| 99 | Speed knob | A potentiometer sets the rate |
| 100 | Police lights | A fast two-colour flasher |

### Sensor basics (101 to 108)

| # | Level | What it teaches |
| --- | --- | --- |
| 101 | Wake the sensor | A module needs VCC and GND |
| 102 | Motion light | A PIR's OUT pin can drive an LED |
| 103 | Touch lamp | A touch sensor works the same way |
| 104 | Upside down | Active LOW: the IR sensor sinks current when it sees something |
| 105 | Five volts only | Dropping 9 V to 5 V for a module |
| 106 | Two sensors, two lights | Two circuits on one supply |
| 107 | Motion buzzer | Driving an active buzzer |
| 108 | Gas alarm | The MQ-2's active-LOW digital output |

### Analog sensors (109 to 118)

| # | Level | What it teaches |
| --- | --- | --- |
| 109 | Read the knob | A potentiometer is a divider you can turn |
| 110 | Light meter | An analog output gives a voltage |
| 111 | Photoresistor divider | Bright light pulls the middle point up |
| 112 | Dark detector | Flip the divider to sense darkness |
| 113 | Thirsty plant | The soil sensor reads higher when dry |
| 114 | Gas level | The MQ-2's analog output |
| 115 | Dimmer | A potentiometer as a variable resistor |
| 116 | How far? | Ultrasonic pulse width grows with distance |
| 117 | Hot or cold | A thermistor divider |
| 118 | Reading active LOW | Predicting an active-LOW pin |

### Sensors + transistors (119 to 128)

| # | Level | What it teaches |
| --- | --- | --- |
| 119 | Night light | A divider into a transistor switch |
| 120 | Daylight alarm | The same, switching the other way |
| 121 | Water me | A diode and a base pull-down set a clean switch-on point |
| 122 | Smoke fan | An analog gas level switching a load |
| 123 | Heat warning | Choosing the divider resistor |
| 124 | Frost warning | Sensing cold |
| 125 | Big load, small sensor | A transistor gives more current than a sensor can |
| 126 | Light and sound | One switch, two loads |
| 127 | All quiet | A NOT stage on a sensor |
| 128 | Path is clear | Flipping an active-LOW signal |

### Sensor logic (129 to 138)

| # | Level | What it teaches |
| --- | --- | --- |
| 129 | Either sensor | Diode OR |
| 130 | Both sensors | Diode AND |
| 131 | Night watch | Dark AND motion |
| 132 | Gas or heat | OR of two analog sensors |
| 133 | Disarm switch | Motion AND NOT touch |
| 134 | Three zones | Three-way OR with an inverted input |
| 135 | Doorbell | Two transistor stages |
| 136 | Two out of three | Majority vote |
| 137 | Hallway switch | XOR from two touch pads |
| 138 | All clear | NOR driving an LED |

### RGB LED (139 to 144)

| # | Level | What it teaches |
| --- | --- | --- |
| 139 | First colour | The 4-leg RGB LED and its common leg |
| 140 | White light | One resistor per colour |
| 141 | Colour switches | Switching colours on and off |
| 142 | Mix yellow | Mixing light |
| 143 | Fade the blue | A knob controls brightness |
| 144 | Sensor colours | Sensors choose the colour |

### Projects (145 to 150)

| # | Level | What it teaches |
| --- | --- | --- |
| 145 | Smart night lamp | Dark AND motion through a transistor |
| 146 | Plant guard | One sensor, a light and a buzzer |
| 147 | Kitchen safety | One output pin, two indicators |
| 148 | Parking sensor | Near and far on two lights |
| 149 | Home security | (Motion OR object) AND dark |
| 150 | Weather light | Temperature as colour |

### After level 150

Endless "Calibration" levels are generated from the level number: odd supply voltages, narrower current windows and lower stress ceilings each time.

## Adding a level

Levels live in `src/missions.js`, grouped into the chapter arrays `BASICS`, `RESISTORS`, `LEDS`, `DIODES`, `TRANSISTORS`, `LOGIC`, `CHIPS`, `ASTABLE`, `SENSOR_BASICS`, `ANALOG`, `TRANSISTOR_SENSE`, `SENSOR_LOGIC`, `RGB_LEVELS` and `PROJECTS`. Sensor levels use `sensorLevel(...)` (truth-tested, with sensor inputs and LED, buzzer, RGB or meter outputs) or `sensorGoal(...)`. A goal level looks like this:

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

Chip levels use `chipLevel(...)`, and timing levels use `timingLevel(...)` or `oscLevel(...)`: a timing level gives `logic.sequence`, a list of steps that set inputs, wait, and check outputs (on/off, a voltage window, or a blink rate measured over a window). Logic levels use the `gate(...)` helper, which builds the standard bench (5 V supply, rails, input switches, output meters) and adds a `logic` block with the inputs, outputs, truth function and part limits.

Always give a new level a `solution` (and an `act` if the player has to press or flip something), then run the level test to prove it can be won.
