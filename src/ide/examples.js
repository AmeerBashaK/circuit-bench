// Starter sketches. Each one brings its own circuit (parts: modules wired to the board's default pins;
// demo: also the button/knob/LED circuit), and {{NAME}} placeholders are filled from that wiring.
export const SKETCHES = {
  dashboard: { name: 'All sensors on the OLED', parts: ['pir', 'sonar', 'ir', 'soil', 'ldr', 'led', 'oled'], code: `#include <Wire.h>
#include <Adafruit_SSD1306.h>

#define PIR_PIN   {{PIR}}
#define TRIG_PIN  {{TRIG}}
#define ECHO_PIN  {{ECHO}}
#define SOIL_PIN  {{SOIL}}
#define LDR_PIN   {{LDR}}
#define IR_PIN    {{IR}}
#define LED_PIN   {{LED}}

Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  Serial.begin(115200);
  pinMode(PIR_PIN, INPUT);
  pinMode(IR_PIN, INPUT);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(LED_PIN, OUTPUT);
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.setTextColor(SSD1306_WHITE);
  Serial.println("Sensor dashboard ready");
}

float readDistance() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  long duration = pulseIn(ECHO_PIN, HIGH, 30000);
  return duration * 0.0343 / 2;
}

void loop() {
  bool motion = digitalRead(PIR_PIN);
  bool obstacle = digitalRead(IR_PIN) == LOW;
  float cm = readDistance();
  int soil = constrain(map(analogRead(SOIL_PIN), {{DRY}}, {{WET}}, 0, 100), 0, 100);
  int light = map(analogRead(LDR_PIN), 0, {{ADCMAX}}, 0, 100);

  digitalWrite(LED_PIN, motion ? HIGH : LOW);

  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.println("SENSOR DASHBOARD");
  display.drawLine(0, 10, 127, 10, SSD1306_WHITE);
  display.setCursor(0, 14);
  display.print("Motion : "); display.println(motion ? "YES" : "no");
  display.print("Dist   : "); display.print(cm, 1); display.println(" cm");
  display.print("Soil   : "); display.print(soil); display.println(" %");
  display.print("Light  : "); display.print(light); display.println(" %");
  display.print("IR     : "); display.println(obstacle ? "BLOCKED" : "clear");
  display.display();

  Serial.printf("motion=%d dist=%.1fcm soil=%d%% light=%d%% ir=%d\\n", motion, cm, soil, light, obstacle);
  delay(500);
}
` },
  components: { name: 'Button, knob and LED', parts: [], demo: true, code: `// Hold the button to light the LED; the knob sets how bright.
#define BUTTON_PIN {{BUTTON}}
#define POT_PIN    {{POT}}
#define LED_PIN    {{LEDC}}

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT_PULLUP);  // the button pulls the pin to GND
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  bool pressed = digitalRead(BUTTON_PIN) == LOW;
  int knob = analogRead(POT_PIN);
  int brightness = map(knob, 0, {{ADCMAX}}, 0, 255);
  analogWrite(LED_PIN, pressed ? brightness : 0);
  Serial.printf("button=%s  knob=%d  led=%d\\n", pressed ? "DOWN" : "up", knob, pressed ? brightness : 0);
  delay(150);
}
` },
  blink: { name: 'Blink the onboard LED', parts: [], code: `void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  Serial.println("LED on");
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  Serial.println("LED off");
  delay(500);
}
` },
  pir: { name: 'PIR motion alarm', parts: ['pir', 'led'], code: `#define PIR_PIN {{PIR}}
#define ALARM_LED {{LED}}

int count = 0;
bool wasMoving = false;

void setup() {
  Serial.begin(115200);
  pinMode(PIR_PIN, INPUT);
  pinMode(ALARM_LED, OUTPUT);
  Serial.println("Waiting for motion...");
}

void loop() {
  bool moving = digitalRead(PIR_PIN) == HIGH;
  if (moving && !wasMoving) {
    count++;
    Serial.print("Motion detected! Count: ");
    Serial.println(count);
  }
  if (!moving && wasMoving) Serial.println("Motion ended");
  digitalWrite(ALARM_LED, moving ? HIGH : LOW);
  wasMoving = moving;
  delay(100);
}
` },
  sonar: { name: 'Ultrasonic distance + bar', parts: ['sonar', 'oled'], code: `#include <Adafruit_SSD1306.h>
#define TRIG_PIN {{TRIG}}
#define ECHO_PIN {{ECHO}}

Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.setTextColor(SSD1306_WHITE);
}

void loop() {
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  long duration = pulseIn(ECHO_PIN, HIGH, 30000);
  float cm = duration * 0.0343 / 2;

  display.clearDisplay();
  display.setTextSize(2);
  display.setCursor(0, 8);
  if (duration == 0) {
    display.println("OUT OF");
    display.println("RANGE");
  } else {
    display.print(cm, 1);
    display.println(" cm");
    int w = constrain(map(cm, 0, 200, 0, 124), 0, 124);
    display.drawRect(0, 44, 128, 14, SSD1306_WHITE);
    display.fillRect(2, 46, w, 10, SSD1306_WHITE);
  }
  display.display();
  Serial.print("Distance: ");
  Serial.print(cm, 1);
  Serial.println(" cm");
  delay(200);
}
` },
  soil: { name: 'Soil moisture monitor', parts: ['soil', 'led'], code: `#define SOIL_PIN {{SOIL}}
#define PUMP_LED {{LED}}

const int DRY = {{DRY}};   // reading in dry air
const int WET = {{WET}};   // reading in water

void setup() {
  Serial.begin(115200);
  pinMode(PUMP_LED, OUTPUT);
}

void loop() {
  int raw = analogRead(SOIL_PIN);
  int percent = constrain(map(raw, DRY, WET, 0, 100), 0, 100);
  Serial.print("Raw: ");
  Serial.print(raw);
  Serial.print("  Moisture: ");
  Serial.print(percent);
  Serial.println("%");
  if (percent < 30) {
    Serial.println("Soil is dry - pump ON");
    digitalWrite(PUMP_LED, HIGH);
  } else {
    digitalWrite(PUMP_LED, LOW);
  }
  delay(1000);
}
` },
  light: { name: 'Light meter with night lamp', parts: ['ldr', 'led'], code: `#define LDR_PIN {{LDR}}
#define LAMP_PIN {{LED}}

void setup() {
  Serial.begin(115200);
  pinMode(LAMP_PIN, OUTPUT);
}

void loop() {
  int raw = analogRead(LDR_PIN);
  int level = map(raw, 0, {{ADCMAX}}, 0, 100);
  Serial.printf("Light %3d%%  ", level);
  for (int i = 0; i < level / 5; i++) Serial.print("#");
  Serial.println();
  digitalWrite(LAMP_PIN, level < 25 ? HIGH : LOW);
  delay(400);
}
` },
  ir: { name: 'IR obstacle counter', parts: ['ir'], code: `#define IR_PIN {{IR}}

int objects = 0;
bool blocked = false;

void setup() {
  Serial.begin(115200);
  pinMode(IR_PIN, INPUT);
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  bool now = digitalRead(IR_PIN) == LOW;
  if (now && !blocked) {
    objects++;
    Serial.print("Object passed. Total: ");
    Serial.println(objects);
  }
  blocked = now;
  digitalWrite(LED_BUILTIN, blocked);
  delay(50);
}
` },
  servo: { name: 'Servo sweep', parts: ['servo'], code: `#include <Servo.h>

#define SERVO_PIN {{SERVO}}

Servo arm;

void setup() {
  Serial.begin(115200);
  arm.attach(SERVO_PIN);
}

void loop() {
  for (int angle = 0; angle <= 180; angle += 10) {
    arm.write(angle);
    Serial.print("Angle: ");
    Serial.println(angle);
    delay(120);
  }
  for (int angle = 180; angle >= 0; angle -= 10) {
    arm.write(angle);
    delay(120);
  }
}
` },
  dht: { name: 'Temperature and humidity (DHT11)', parts: ['dht'], code: `#include <DHT.h>

#define DHT_PIN {{DHT}}

DHT dht(DHT_PIN, DHT11);

void setup() {
  Serial.begin(115200);
  dht.begin();
  Serial.println("Move the sliders on the DHT11 to change the room.");
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    Serial.println("DHT11 not answering. Check the wiring.");
  } else {
    Serial.print("Temperature: ");
    Serial.print(t, 0);
    Serial.print(" C   Humidity: ");
    Serial.print(h, 0);
    Serial.println(" %");
  }
  delay(2000);
}
` },
  relay: { name: 'Relay switches a lamp', parts: ['relay', 'lamp'], code: `// The relay is a switch the board flips with a magnet.
// The lamp runs on its own 12 V battery: the board never touches that power.
#define RELAY_PIN {{RELAY}}

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
}

void loop() {
  digitalWrite(RELAY_PIN, HIGH);
  Serial.println("Relay ON: lamp lit");
  delay(2000);
  digitalWrite(RELAY_PIN, LOW);
  Serial.println("Relay OFF: lamp dark");
  delay(2000);
}
` },
  rgb: { name: 'RGB colour mixer', parts: ['rgb'], code: `#define R_PIN {{RGB_R}}
#define G_PIN {{RGB_G}}
#define B_PIN {{RGB_B}}

void setColor(int r, int g, int b) {
  analogWrite(R_PIN, r);
  analogWrite(G_PIN, g);
  analogWrite(B_PIN, b);
}

void setup() {
  Serial.begin(115200);
  pinMode(R_PIN, OUTPUT);
  pinMode(G_PIN, OUTPUT);
  pinMode(B_PIN, OUTPUT);
}

void loop() {
  setColor(255, 0, 0);   Serial.println("Red");    delay(800);
  setColor(0, 255, 0);   Serial.println("Green");  delay(800);
  setColor(0, 0, 255);   Serial.println("Blue");   delay(800);
  setColor(255, 140, 0); Serial.println("Orange"); delay(800);
  setColor(160, 0, 255); Serial.println("Purple"); delay(800);
  setColor(255, 255, 255); Serial.println("White"); delay(800);
}
` },
  seg7: { name: '7-segment counter 0 to 9', parts: ['seg7'], code: `// Each digit is a pattern of segments a to g (bit 0 = a ... bit 6 = g).
const int SEG[7] = { {{SEG_A}}, {{SEG_B}}, {{SEG_C}}, {{SEG_D}}, {{SEG_E}}, {{SEG_F}}, {{SEG_G}} };
const byte DIGITS[10] = { 0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F };

void showDigit(int n) {
  for (int i = 0; i < 7; i++) {
    digitalWrite(SEG[i], (DIGITS[n] >> i) & 1);
  }
}

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < 7; i++) {
    pinMode(SEG[i], OUTPUT);
  }
}

void loop() {
  for (int n = 0; n < 10; n++) {
    showDigit(n);
    Serial.println(n);
    delay(800);
  }
}
` },
  gas: { name: 'Gas alarm (MQ-2)', parts: ['gas', 'led'], code: `// The MQ-2 gives two readings: AO rises with the gas level,
// and DO drops LOW once the gas passes the alarm level set on its knob.
#define GAS_DO {{GAS_D}}
#define GAS_AO {{GAS_A}}
#define LED_PIN {{LED}}

void setup() {
  Serial.begin(115200);
  pinMode(GAS_DO, INPUT);
  pinMode(LED_PIN, OUTPUT);
  Serial.println("Scroll on the gas sensor to add gas.");
}

void loop() {
  int level = analogRead(GAS_AO);
  bool alarm = digitalRead(GAS_DO) == LOW;
  digitalWrite(LED_PIN, alarm ? HIGH : LOW);
  Serial.print("Gas level: ");
  Serial.print(level);
  Serial.println(alarm ? "   ALARM" : "");
  delay(500);
}
` },
  touch: { name: 'Touch lamp (TTP223)', parts: ['touch', 'led'], code: `// Each tap on the touch pad switches the lamp on or off.
#define TOUCH_PIN {{TOUCH}}
#define LED_PIN {{LED}}

bool lampOn = false;
bool wasTouched = false;

void setup() {
  Serial.begin(115200);
  pinMode(TOUCH_PIN, INPUT);
  pinMode(LED_PIN, OUTPUT);
  Serial.println("Hold the mouse on the touch pad to tap it.");
}

void loop() {
  bool touched = digitalRead(TOUCH_PIN) == HIGH;
  if (touched && !wasTouched) {
    lampOn = !lampOn;
    digitalWrite(LED_PIN, lampOn ? HIGH : LOW);
    Serial.println(lampOn ? "Lamp ON" : "Lamp OFF");
  }
  wasTouched = touched;
  delay(30);
}
` },
  rgbButtons: { name: 'RGB LED (4-leg): a button toggles each colour', parts: [], rgb: 'buttons', code: `// Three buttons, one per colour. Each press switches that colour on or off,
// so you can mix red, green, blue, yellow, cyan, magenta and white.
const int LEDS[3] = { {{RGB_R}}, {{RGB_G}}, {{RGB_B}} };
const int BTNS[3] = { {{BTN_R}}, {{BTN_G}}, {{BTN_B}} };
bool lit[3] = { false, false, false };
bool wasDown[3] = { false, false, false };

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < 3; i++) {
    pinMode(LEDS[i], OUTPUT);
    pinMode(BTNS[i], INPUT_PULLUP);
  }
  Serial.println("Press the buttons to mix colours.");
}

void loop() {
  for (int i = 0; i < 3; i++) {
    bool down = digitalRead(BTNS[i]) == LOW;
    if (down && !wasDown[i]) {
      lit[i] = !lit[i];
      digitalWrite(LEDS[i], lit[i] ? HIGH : LOW);
      Serial.print("R G B: ");
      Serial.print(lit[0]);
      Serial.print(" ");
      Serial.print(lit[1]);
      Serial.print(" ");
      Serial.println(lit[2]);
    }
    wasDown[i] = down;
  }
  delay(20);
}
` },
  rgbKnobs: { name: 'RGB LED (4-leg): knobs mix every shade', parts: [], rgb: 'knobs', code: `// Three knobs set the brightness of red, green and blue with PWM,
// so every shade in between is possible.
const int LEDS[3] = { {{RGB_R}}, {{RGB_G}}, {{RGB_B}} };
const int KNOBS[3] = { {{POT_R}}, {{POT_G}}, {{POT_B}} };

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < 3; i++) {
    pinMode(LEDS[i], OUTPUT);
  }
  Serial.println("Scroll on the knobs to mix a colour.");
}

void loop() {
  int duty[3];
  for (int i = 0; i < 3; i++) {
    int raw = analogRead(KNOBS[i]);
    duty[i] = map(raw, 0, {{ADCMAX}}, 0, 255);
    analogWrite(LEDS[i], duty[i]);
  }
  Serial.print("R ");
  Serial.print(duty[0]);
  Serial.print("  G ");
  Serial.print(duty[1]);
  Serial.print("  B ");
  Serial.println(duty[2]);
  delay(300);
}
` },
  echo: { name: 'Serial echo (type below)', parts: [], code: `void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.println("Type on or off and press Send.");
}

void loop() {
  if (Serial.available() > 0) {
    String text = Serial.readStringUntil('\\n');
    Serial.print("You said: ");
    Serial.println(text);
    if (text == "on") digitalWrite(LED_BUILTIN, HIGH);
    if (text == "off") digitalWrite(LED_BUILTIN, LOW);
  }
  delay(20);
}
` },
  dino: { name: 'Dino game: OLED, button and buzzer', parts: ['oled'], game: true, code: `// ESP32 Dino Run
// Srasta Solutions, MIT License (see LICENSE)
//
// Hardware: {{BOARD}}, 128x64 SSD1306 I2C OLED, push button, passive buzzer.
// On a real ESP32, use the arduino-esp32 core 3.x (tone() and noTone() are built in from 3.0).
// Libraries: Adafruit GFX Library, Adafruit SSD1306.

#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

// =====================================================
// DISPLAY
// =====================================================

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64

Adafruit_SSD1306 display(
  SCREEN_WIDTH,
  SCREEN_HEIGHT,
  &Wire,
  -1
);

// =====================================================
// PINS
// =====================================================

#define BUTTON_PIN {{BUTTON}}
#define BUZZER_PIN {{BUZZER}}

// =====================================================
// GAME STATES
// =====================================================

enum GameState {
  WAITING,
  PLAYING,
  GAME_OVER
};

GameState gameState = WAITING;

// =====================================================
// DINO
// =====================================================

// Sprite size. Must match the bitmap data below (24 x 24 pixels).
#define DINO_WIDTH 24
#define DINO_HEIGHT 24

// The last sprite row is empty, so the feet sit on row 22.
// With the ground line at y = 63, the sprite top stays at y = 40.
const float DINO_GROUND_Y = 40;

int dinoX = 15;
float dinoY = DINO_GROUND_Y;

bool isJumping = false;

float dinoVelocity = 0;

const float GRAVITY = 0.8;
const float JUMP_FORCE = -7.5;

int animationFrame = 0;

// =====================================================
// CACTUS
// =====================================================

float cactusX = 128;
int cactusY = 46;

const int CACTUS_WIDTH = 8;
const int CACTUS_HEIGHT = 17;

// =====================================================
// GAME
// =====================================================

int score = 0;

float gameSpeed = 2.5;

unsigned long animationTimer = 0;

// =====================================================
// BUTTON DEBOUNCE
// =====================================================

bool lastButtonState = HIGH;

unsigned long lastButtonPress = 0;

const unsigned long debounceDelay = 150;

// =====================================================
// DINO SPRITES (24 x 24, 3 bytes per row)
// =====================================================

// Running frame 1

const unsigned char dinoFrame1[] PROGMEM = {

  0b00000000, 0b00011111, 0b11100000,
  0b00000000, 0b00111111, 0b11110000,
  0b00000000, 0b01111111, 0b11110000,
  0b00000000, 0b01111111, 0b11110000,
  0b00000000, 0b01110000, 0b00000000,
  0b00000000, 0b01111111, 0b11100000,
  0b00000000, 0b01111111, 0b11100000,
  0b00000000, 0b01111111, 0b11100000,

  0b00000000, 0b01111111, 0b11100000,
  0b00000000, 0b01111111, 0b11100000,
  0b00000000, 0b01111111, 0b11100000,
  0b00000000, 0b00111111, 0b11000000,

  0b00000000, 0b00111111, 0b11000000,
  0b00000000, 0b00111111, 0b11000000,
  0b00000000, 0b00111111, 0b11000000,

  0b00000000, 0b00111111, 0b10000000,
  0b00000000, 0b00111111, 0b10000000,

  0b00000000, 0b00110011, 0b00000000,
  0b00000000, 0b00110011, 0b00000000,
  0b00000000, 0b00110011, 0b00000000,

  0b00000000, 0b01100011, 0b00000000,
  0b00000000, 0b11000011, 0b00000000,
  0b00000000, 0b11000011, 0b00000000,
  0b00000000, 0b00000000, 0b00000000
};

// Running frame 2

const unsigned char dinoFrame2[] PROGMEM = {

  0b00000000, 0b00011111, 0b11100000,
  0b00000000, 0b00111111, 0b11110000,
  0b00000000, 0b01111111, 0b11110000,
  0b00000000, 0b01111111, 0b11110000,
  0b00000000, 0b01110000, 0b00000000,
  0b00000000, 0b01111111, 0b11100000,
  0b00000000, 0b01111111, 0b11100000,
  0b00000000, 0b01111111, 0b11100000,

  0b00000000, 0b01111111, 0b11100000,
  0b00000000, 0b01111111, 0b11100000,
  0b00000000, 0b01111111, 0b11100000,
  0b00000000, 0b00111111, 0b11000000,

  0b00000000, 0b00111111, 0b11000000,
  0b00000000, 0b00111111, 0b11000000,
  0b00000000, 0b00111111, 0b11000000,

  0b00000000, 0b00111111, 0b10000000,
  0b00000000, 0b00111111, 0b10000000,

  0b00000000, 0b00110011, 0b00000000,
  0b00000000, 0b00110011, 0b00000000,

  0b00000000, 0b00110011, 0b00000000,
  0b00000000, 0b01100011, 0b00000000,

  0b00000000, 0b11000011, 0b00000000,
  0b00000000, 0b11000011, 0b00000000,
  0b00000000, 0b00000000, 0b00000000
};


// =====================================================
// SETUP
// =====================================================

void setup() {

  Serial.begin(115200);

  // Button
  pinMode(BUTTON_PIN, INPUT_PULLUP);

  // Buzzer
  pinMode(BUZZER_PIN, OUTPUT);

  // OLED
  {{WIRE_BEGIN}};
  Wire.setClock(400000);  // faster I2C, smoother frames

  if (!display.begin(
        SSD1306_SWITCHCAPVCC,
        0x3C
      )) {

    Serial.println("OLED not found!");

    while (true);
  }

  display.clearDisplay();
  display.display();

  showStartScreen();
}


// =====================================================
// MAIN LOOP
// =====================================================

void loop() {

  handleButton();

  if (gameState == PLAYING) {

    updateGame();

    drawGame();
  }

  else if (gameState == WAITING) {

    showStartScreen();
  }

  else if (gameState == GAME_OVER) {

    showGameOverScreen();
  }
}


// =====================================================
// BUTTON HANDLING
// =====================================================

void handleButton() {

  bool buttonState = digitalRead(BUTTON_PIN);


  // Detect button press

  if (lastButtonState == HIGH &&
      buttonState == LOW) {

    if (millis() - lastButtonPress > debounceDelay) {

      lastButtonPress = millis();


      // ------------------------------------------------
      // WAITING -> START GAME
      // ------------------------------------------------

      if (gameState == WAITING) {

        startGame();
      }


      // ------------------------------------------------
      // PLAYING -> JUMP
      // ------------------------------------------------

      else if (gameState == PLAYING) {

        if (!isJumping) {

          isJumping = true;

          dinoVelocity = JUMP_FORCE;

          playJumpSound();
        }
      }


      // ------------------------------------------------
      // GAME OVER -> RESTART
      // ------------------------------------------------

      else if (gameState == GAME_OVER) {

        startGame();
      }
    }
  }

  lastButtonState = buttonState;
}


// =====================================================
// START GAME
// =====================================================

void startGame() {

  gameState = PLAYING;

  score = 0;

  gameSpeed = 2.5;

  dinoX = 15;

  dinoY = DINO_GROUND_Y;

  dinoVelocity = 0;

  isJumping = false;

  cactusX = 128;

  animationFrame = 0;

  animationTimer = millis();

  playStartSound();

  display.clearDisplay();

  display.display();
}


// =====================================================
// UPDATE GAME
// =====================================================

void updateGame() {


  // ---------------------------------------------------
  // DINO PHYSICS
  // ---------------------------------------------------

  if (isJumping) {

    dinoVelocity += GRAVITY;

    dinoY += dinoVelocity;


    // Ground

    if (dinoY >= DINO_GROUND_Y) {

      dinoY = DINO_GROUND_Y;

      dinoVelocity = 0;

      isJumping = false;
    }
  }


  // ---------------------------------------------------
  // MOVE CACTUS
  // ---------------------------------------------------

  cactusX -= gameSpeed;


  // ---------------------------------------------------
  // CACTUS PASSED
  // ---------------------------------------------------

  if (cactusX < -CACTUS_WIDTH) {

    cactusX = 128;

    score++;


    // Increase difficulty

    gameSpeed += 0.15;


    // Maximum speed

    if (gameSpeed > 6) {

      gameSpeed = 6;
    }


    // Optional score sound

    playScoreSound();
  }


  // ---------------------------------------------------
  // DINO ANIMATION
  // ---------------------------------------------------

  if (millis() - animationTimer > 120) {

    animationTimer = millis();

    animationFrame++;


    if (animationFrame > 1) {

      animationFrame = 0;
    }
  }


  // ---------------------------------------------------
  // COLLISION
  // ---------------------------------------------------

  if (checkCollision()) {

    gameState = GAME_OVER;

    playGameOverSound();
  }
}


// =====================================================
// COLLISION DETECTION
// =====================================================

bool checkCollision() {

  int dinoLeft = dinoX + 2;

  int dinoRight =
    dinoX + DINO_WIDTH - 2;

  int dinoTop = (int)dinoY + 2;

  int dinoBottom =
    (int)dinoY + DINO_HEIGHT - 1;


  int cactusLeft = (int)cactusX;

  int cactusRight =
    (int)cactusX + CACTUS_WIDTH;

  int cactusTop = cactusY;

  int cactusBottom =
    cactusY + CACTUS_HEIGHT;


  if (dinoRight > cactusLeft &&
      dinoLeft < cactusRight &&
      dinoBottom > cactusTop &&
      dinoTop < cactusBottom) {

    return true;
  }


  return false;
}


// =====================================================
// DRAW GAME
// =====================================================

void drawGame() {

  display.clearDisplay();


  // ---------------------------------------------------
  // GROUND
  // ---------------------------------------------------

  display.drawLine(
    0,
    63,
    127,
    63,
    SSD1306_WHITE
  );


  // ---------------------------------------------------
  // DINO
  // ---------------------------------------------------

  if (animationFrame == 0) {

    display.drawBitmap(
      dinoX,
      (int)dinoY,
      dinoFrame1,
      DINO_WIDTH,
      DINO_HEIGHT,
      SSD1306_WHITE
    );

  }

  else {

    display.drawBitmap(
      dinoX,
      (int)dinoY,
      dinoFrame2,
      DINO_WIDTH,
      DINO_HEIGHT,
      SSD1306_WHITE
    );
  }


  // ---------------------------------------------------
  // CACTUS
  // ---------------------------------------------------

  drawCactus(
    (int)cactusX,
    cactusY
  );


  // ---------------------------------------------------
  // SCORE
  // ---------------------------------------------------

  display.setTextSize(1);

  display.setTextColor(
    SSD1306_WHITE
  );

  display.setCursor(
    95,
    2
  );

  display.print(score);


  display.display();
}


// =====================================================
// DRAW CACTUS
// =====================================================

void drawCactus(
  int x,
  int y
) {

  // Main stem

  display.fillRect(
    x + 3,
    y,
    4,
    17,
    SSD1306_WHITE
  );


  // Left branch

  display.fillRect(
    x,
    y + 6,
    4,
    3,
    SSD1306_WHITE
  );

  display.fillRect(
    x,
    y + 4,
    3,
    5,
    SSD1306_WHITE
  );


  // Right branch

  display.fillRect(
    x + 7,
    y + 3,
    4,
    3,
    SSD1306_WHITE
  );

  display.fillRect(
    x + 8,
    y + 1,
    3,
    5,
    SSD1306_WHITE
  );
}


// =====================================================
// START SCREEN
// =====================================================

void showStartScreen() {

  display.clearDisplay();


  // Title

  display.setTextColor(
    SSD1306_WHITE
  );

  display.setTextSize(2);

  display.setCursor(
    22,
    8
  );

  display.println("DINO");


  // Instruction

  display.setTextSize(1);

  display.setCursor(
    30,
    35
  );

  display.println(
    "CLICK TO START"
  );


  // Ground

  display.drawLine(
    0,
    63,
    127,
    63,
    SSD1306_WHITE
  );


  display.display();

  delay(100);
}


// =====================================================
// GAME OVER SCREEN
// =====================================================

void showGameOverScreen() {

  display.clearDisplay();


  // GAME OVER

  display.setTextColor(
    SSD1306_WHITE
  );

  display.setTextSize(2);

  display.setCursor(
    16,
    5
  );

  display.println(
    "GAME OVER"
  );


  // SCORE

  display.setTextSize(1);

  display.setCursor(
    42,
    30
  );

  display.print(
    "SCORE: "
  );

  display.print(score);


  // Restart instruction

  display.setCursor(
    25,
    47
  );

  display.println(
    "CLICK TO START"
  );


  display.display();

  delay(100);
}


// =====================================================
// SOUND FUNCTIONS
// =====================================================


// -----------------------------------------------------
// GAME START SOUND
// -----------------------------------------------------

void playStartSound() {

  tone(
    BUZZER_PIN,
    700,
    100
  );

  delay(120);

  tone(
    BUZZER_PIN,
    1000,
    150
  );

  delay(180);

  noTone(BUZZER_PIN);
}


// -----------------------------------------------------
// JUMP SOUND
// -----------------------------------------------------

void playJumpSound() {

  tone(
    BUZZER_PIN,
    1200,
    60
  );
}


// -----------------------------------------------------
// SCORE SOUND
// -----------------------------------------------------

void playScoreSound() {

  tone(
    BUZZER_PIN,
    900,
    40
  );
}


// -----------------------------------------------------
// GAME OVER SOUND
// -----------------------------------------------------

void playGameOverSound() {

  tone(
    BUZZER_PIN,
    500,
    200
  );

  delay(220);

  tone(
    BUZZER_PIN,
    250,
    400
  );

  delay(420);

  noTone(BUZZER_PIN);
}
` },
  motor: { name: 'TT motor on an L298N: speed and direction', parts: [], motor: true, code: `// A TT gear motor on an L298N motor driver.
// The battery pack powers the motor through the L298N; the board only sends signals.
// Speed: PWM on ENA (its jumper is off). Direction: IN1 and IN2. The L298N's GND must join the board's GND.

#define ENA {{ENA}}
#define IN1 {{IN1}}
#define IN2 {{IN2}}

void setup() {
  Serial.begin(115200);
  pinMode(ENA, OUTPUT);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
}

// speed from -255 (full reverse) to 255 (full forward); 0 stops.
void drive(int speed) {
  digitalWrite(IN1, speed > 0 ? HIGH : LOW);
  digitalWrite(IN2, speed < 0 ? HIGH : LOW);
  analogWrite(ENA, abs(speed));
}

void loop() {
  Serial.println("Forward, speeding up");
  for (int s = 80; s <= 255; s += 25) {
    drive(s);
    delay(300);
  }
  delay(1000);

  Serial.println("Stop");
  drive(0);
  delay(1000);

  Serial.println("Reverse, half speed");
  drive(-150);
  delay(2000);

  drive(0);
  delay(1000);
}
` },
};

export function fillSketch(code, pins) {
  return code.replace(/\{\{(\w+)\}\}/g, (m, k) => pins[k] ?? m);
}
