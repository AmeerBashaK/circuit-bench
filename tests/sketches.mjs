// Test sketches for the Maker IDE's C++ translator and runtime. Each one prints known results to Serial;
// `expect` is what a real board prints (in order, each line must appear). `board` defaults to the ESP32.
// `error` means the sketch must be refused at compile time with that text in the message.

export const SKETCHES = [
  { name: 'blink', expect: ['on', 'off'], code: `
void setup() { Serial.begin(115200); pinMode(LED_BUILTIN, OUTPUT); }
void loop() { digitalWrite(LED_BUILTIN, HIGH); Serial.println("on"); delay(20); digitalWrite(LED_BUILTIN, LOW); Serial.println("off"); delay(20); }` },

  { name: 'integer maths', expect: ['3', '1', '-3', '2', '3.50', '33', '0', '3', '12'], code: `
int a = 7, b = 2;
void setup() {
  Serial.begin(9600);
  Serial.println(a / b);          // 3
  Serial.println(a % b);          // 1
  Serial.println(-7 / 2);         // -3
  int avg = (3 + 2) / 2;          // 2
  Serial.println(avg);
  Serial.println(7.0 / 2);        // 3.50
  int n = 335; Serial.println(n / 10);    // 33
  Serial.println(1 / 2);          // 0
  float f = 3.9; int t = (int)f; Serial.println(t);  // 3
  long big = 12; Serial.println(big);
}
void loop() {}` },

  { name: 'int overflow on Uno', board: 'uno', expect: ['-32768', '0', '255', '44'], code: `
void setup() {
  Serial.begin(9600);
  int x = 32767; x++; Serial.println(x);
  byte b = 255; b++; Serial.println(b);
  byte c = 0; c--; Serial.println(c);
  byte d = 300; Serial.println(d);
}
void loop() {}` },

  { name: 'int on ESP32 is 32-bit', expect: ['32768', '2147483647'], code: `
void setup() { Serial.begin(115200); int x = 32767; x++; Serial.println(x); long m = 2147483647; Serial.println(m); }
void loop() {}` },

  { name: 'float printing', expect: ['5.00', '3.14', '3.1416', '2.5', '0.33'], code: `
float f = 5;
void setup() {
  Serial.begin(115200);
  Serial.println(f);
  Serial.println(3.14159);
  Serial.println(3.14159, 4);
  Serial.println(String(2.5, 1));
  Serial.println(1.0 / 3);
}
void loop() {}` },

  { name: 'chars', expect: ['A', 'B', '66', 'b', 'x=7', '2', 'yes'], code: `
char c = 'A';
void setup() {
  Serial.begin(115200);
  Serial.println(c);
  char d = c + 1; Serial.println(d);
  Serial.println(c + 1);
  Serial.println((char)tolower('B'));
  String s = "x="; s += '7'; Serial.println(s);
  char e = '7'; int v = e - '5'; Serial.println(v);
  if (c == 'A') Serial.println("yes");
}
void loop() {}` },

  { name: 'String methods', expect: ['HELLO', '5', 'ell', 'true', '42', '3', 'he**o', 'ok', '13.500'], code: `
void setup() {
  Serial.begin(115200);
  String s = "hello";
  String u = s; u.toUpperCase(); Serial.println(u);
  Serial.println(s.length());
  Serial.println(s.substring(1, 4));
  Serial.println(s.startsWith("he") ? "true" : "false");
  String n = "42"; Serial.println(n.toInt());
  Serial.println(s.indexOf('l') + 1);
  String r = s; r.replace("l", "*"); Serial.println(r);
  if (s.charAt(0) == 'h') Serial.println("ok");
  String t = String(13.5); Serial.println(t + "0");
}
void loop() {}` },

  { name: 'arrays', expect: ['15', '5', '9', '0', '3'], code: `
int nums[] = {1, 2, 3, 4, 5};
int grid[3][3] = {{1, 2, 3}, {4, 5, 6}, {7, 8, 9}};
int empty[4];
const int N = sizeof(nums) / sizeof(nums[0]);
void setup() {
  Serial.begin(115200);
  int sum = 0; for (int i = 0; i < N; i++) sum += nums[i];
  Serial.println(sum);
  Serial.println(N);
  Serial.println(grid[2][2]);
  Serial.println(empty[3]);
  int partial[5] = {1, 2, 3}; Serial.println(partial[2]);
}
void loop() {}` },

  { name: 'enum and switch', expect: ['GREEN', '2', 'state 1'], code: `
enum Light { RED, GREEN, BLUE };
enum class Mode { OFF, ON };
Light l = GREEN;
Mode m = Mode::ON;
void setup() {
  Serial.begin(115200);
  switch (l) { case RED: Serial.println("RED"); break; case GREEN: Serial.println("GREEN"); break; default: Serial.println("?"); }
  Serial.println(BLUE);
  if (m == Mode::ON) Serial.println("state 1");
}
void loop() {}` },

  { name: 'struct', expect: ['3,4', '10', 'Bob', '2'], code: `
struct Point { int x; int y; };
struct Person { String name; int age; };
Point p = {3, 4};
Point pts[2] = {{1, 2}, {5, 10}};
Person people[] = {{"Ann", 30}, {"Bob", 25}};
int dist(Point a) { return a.x + a.y; }
void setup() {
  Serial.begin(115200);
  Serial.print(p.x); Serial.print(","); Serial.println(p.y);
  Serial.println(pts[1].y);
  Serial.println(people[1].name);
  Point q; q.x = 1; q.y = 1; Serial.println(dist(q));
}
void loop() {}` },

  { name: 'class', expect: ['LED 5 on', 'count 2', 'blinks 3'], code: `
class Led {
  int pin;
  bool state = false;
  public:
    int blinks;
    Led(int p) : pin(p), blinks(0) {}
    void on() { state = true; Serial.print("LED "); Serial.print(pin); Serial.println(" on"); }
    void blink() { blinks++; }
};
class Counter {
  public:
    int n = 0;
    void add() { n++; }
};
Led led(5);
Counter c;
void setup() {
  Serial.begin(115200);
  led.on();
  c.add(); c.add(); Serial.print("count "); Serial.println(c.n);
  led.blink(); led.blink(); led.blink(); Serial.print("blinks "); Serial.println(led.blinks);
}
void loop() {}` },

  { name: 'functions, prototypes, defaults, recursion', expect: ['7', '120', '10', '11'], code: `
int add(int a, int b);
long fact(int n);
int bump(int x, int by = 1) { return x + by; }
void setup() {
  Serial.begin(115200);
  Serial.println(add(3, 4));
  Serial.println(fact(5));
  Serial.println(bump(9));
  Serial.println(bump(9, 2));
}
int add(int a, int b) { return a + b; }
long fact(int n) { return n <= 1 ? 1 : n * fact(n - 1); }
void loop() {}` },

  { name: 'static locals', expect: ['1', '2', '3'], code: `
int counter() { static int n = 0; n++; return n; }
void setup() { Serial.begin(115200); Serial.println(counter()); Serial.println(counter()); Serial.println(counter()); }
void loop() {}` },

  { name: 'preprocessor', expect: ['16', 'esp', '1', 'debug on'], code: `
#define SQUARE(x) ((x) * (x))
#define DEBUG
#define LEVEL 2
#ifdef ESP32
  #define BOARD "esp"
#else
  #define BOARD "avr"
#endif
void setup() {
  Serial.begin(115200);
  Serial.println(SQUARE(4));
  Serial.println(BOARD);
#if LEVEL > 1
  Serial.println(1);
#else
  Serial.println(0);
#endif
#ifdef DEBUG
  Serial.println("debug on");
#endif
}
void loop() {}` },

  { name: 'char buffers and C strings', expect: ['T=21.5', 'abc', '3', 'hi there', '0', '00042', 'ab'], code: `
char buf[32];
char name[] = "abc";
const char* greet = "hi";
void setup() {
  Serial.begin(115200);
  float t = 21.5;
  sprintf(buf, "T=%.1f", t); Serial.println(buf);
  Serial.println(name);
  Serial.println(strlen(name));
  char msg[20]; strcpy(msg, greet); strcat(msg, " there"); Serial.println(msg);
  Serial.println(strcmp(name, "abc"));
  snprintf(buf, sizeof(buf), "%05d", 42); Serial.println(buf);
  name[2] = 0; Serial.println(name);
}
void loop() {}` },

  { name: 'dtostrf and itoa', board: 'uno', expect: ['  3.14', 'ff'], code: `
char out[10];
void setup() { Serial.begin(9600); dtostrf(3.14159, 6, 2, out); Serial.println(out); itoa(255, out, 16); Serial.println(out); }
void loop() {}` },

  { name: 'sprintf %f on Uno prints ?', board: 'uno', expect: ['v=?'], code: `
char b[16];
void setup() { Serial.begin(9600); sprintf(b, "v=%f", 1.5); Serial.println(b); }
void loop() {}` },

  { name: 'bits and hex', expect: ['1', '5', 'FF', '1010', '255', '12'], code: `
void setup() {
  Serial.begin(115200);
  Serial.println(bitRead(5, 0));
  byte x = 1; bitSet(x, 2); Serial.println(x);
  Serial.println(255, HEX);
  Serial.println(10, BIN);
  Serial.println(0xFF);
  Serial.println(B1100);
}
void loop() {}` },

  { name: 'math', expect: ['5', '9.00', '1.00', '50', '10', '3'], code: `
void setup() {
  Serial.begin(115200);
  Serial.println(abs(-5));
  Serial.println(pow(3, 2));
  Serial.println(sin(HALF_PI));
  Serial.println(map(512, 0, 1023, 0, 100));
  Serial.println(constrain(15, 0, 10));
  Serial.println(max(1, 3));
}
void loop() {}` },

  { name: 'millis timing without delay', expect: ['tick', 'tick'], code: `
unsigned long last = 0;
int ticks = 0;
void setup() { Serial.begin(115200); }
void loop() {
  if (millis() - last >= 30) { last = millis(); if (ticks < 2) Serial.println("tick"); ticks++; }
}` },

  { name: 'while loop busy-wait does not freeze', expect: ['waited'], code: `
void setup() {
  Serial.begin(115200);
  unsigned long t = millis();
  while (millis() - t < 50) { }
  Serial.println("waited");
}
void loop() { while (true); }` },

  { name: 'do while and nested loops', expect: ['3', '6'], code: `
void setup() {
  Serial.begin(115200);
  int i = 0; do { i++; } while (i < 3); Serial.println(i);
  int n = 0; for (int a = 0; a < 2; a++) for (int b = 0; b < 3; b++) n++;
  Serial.println(n);
}
void loop() {}` },

  { name: 'serial input', input: '42\nhello\n', expect: ['got 42', 'word hello'], code: `
void setup() { Serial.begin(115200); }
void loop() {
  if (Serial.available()) {
    int n = Serial.parseInt();
    Serial.read();
    String w = Serial.readStringUntil('\\n');
    Serial.print("got "); Serial.println(n);
    Serial.print("word "); Serial.println(w);
    while (true) delay(1000);
  }
}` },

  { name: 'tone and ledc', expect: ['tone ok', 'ledc ok'], code: `
void setup() {
  Serial.begin(115200);
  tone(18, 440, 100); noTone(18); Serial.println("tone ok");
  ledcAttach(4, 5000, 8); ledcWrite(4, 128); Serial.println("ledc ok");
}
void loop() {}` },

  { name: 'ledc core 2 API', expect: ['done'], code: `
void setup() { Serial.begin(115200); ledcSetup(0, 5000, 8); ledcAttachPin(2, 0); ledcWrite(0, 200); Serial.println("done"); }
void loop() {}` },

  { name: 'interrupts', expect: ['attached'], code: `
volatile int presses = 0;
void IRAM_ATTR onPress() { presses++; }
void setup() { Serial.begin(115200); pinMode(4, INPUT_PULLUP); attachInterrupt(digitalPinToInterrupt(4), onPress, FALLING); Serial.println("attached"); }
void loop() {}` },

  { name: 'EEPROM', board: 'uno', expect: ['123', '3.50'], code: `
#include <EEPROM.h>
void setup() {
  Serial.begin(9600);
  EEPROM.write(0, 123); Serial.println(EEPROM.read(0));
  float f = 3.5; EEPROM.put(10, f);
  float g = 0; EEPROM.get(10, g); Serial.println(g);
}
void loop() {}` },

  { name: 'Preferences', expect: ['7'], code: `
#include <Preferences.h>
Preferences prefs;
void setup() { Serial.begin(115200); prefs.begin("app", false); prefs.putInt("boots", 7); Serial.println(prefs.getInt("boots", 0)); prefs.end(); }
void loop() {}` },

  { name: 'OLED Adafruit GFX shapes', expect: ['drawn 128x64'], code: `
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
Adafruit_SSD1306 display(128, 64, &Wire, -1);
const unsigned char icon[] PROGMEM = { 0xFF, 0x81, 0x81, 0xFF };
void setup() {
  Serial.begin(115200);
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.clearDisplay();
  display.drawRect(0, 0, 10, 10, SSD1306_WHITE);
  display.fillCircle(30, 30, 5, SSD1306_WHITE);
  display.drawTriangle(50, 10, 60, 30, 40, 30, SSD1306_WHITE);
  display.fillTriangle(70, 10, 80, 30, 60, 30, SSD1306_WHITE);
  display.drawRoundRect(90, 5, 30, 20, 5, SSD1306_WHITE);
  display.fillRoundRect(90, 30, 30, 20, 5, SSD1306_INVERSE);
  display.drawBitmap(0, 40, icon, 8, 4, SSD1306_WHITE);
  int16_t x1, y1; uint16_t w, h;
  display.getTextBounds("Hi", 0, 0, &x1, &y1, &w, &h);
  display.setTextSize(2); display.setTextColor(SSD1306_WHITE, SSD1306_BLACK); display.setCursor(0, 50); display.print("Hi");
  display.display();
  Serial.print("drawn "); Serial.print(display.width()); Serial.print("x"); Serial.println(display.height());
}
void loop() {}` },

  { name: 'U8g2', expect: ['u8g2 ok'], code: `
#include <U8g2lib.h>
#include <Wire.h>
U8G2_SSD1306_128X64_NONAME_F_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE);
void setup() { Serial.begin(115200); u8g2.begin(); }
void loop() {
  u8g2.clearBuffer(); u8g2.setFont(u8g2_font_ncenB08_tr); u8g2.drawStr(0, 10, "Hello"); u8g2.drawBox(0, 20, 10, 10); u8g2.sendBuffer();
  Serial.println("u8g2 ok"); while (1) delay(100);
}` },

  { name: 'Servo and DHT and NewPing', expect: ['servo 90', 'libs ok'], code: `
#include <Servo.h>
#include <DHT.h>
#include <NewPing.h>
Servo s;
DHT dht(4, DHT11);
NewPing sonar(5, 18, 200);
void setup() { Serial.begin(115200); s.attach(13); s.write(90); dht.begin(); Serial.print("servo "); Serial.println(s.read()); float t = dht.readTemperature(); int cm = sonar.ping_cm(); Serial.println("libs ok"); }
void loop() {}` },

  { name: 'ESP32Servo', expect: ['esp32servo ok'], code: `
#include <ESP32Servo.h>
Servo myservo;
void setup() { Serial.begin(115200); ESP32PWM::allocateTimer(0); myservo.setPeriodHertz(50); myservo.attach(13, 500, 2400); myservo.write(45); Serial.println("esp32servo ok"); }
void loop() {}` },

  { name: 'I2C scanner finds nothing unwired', expect: ['scan done 0'], code: `
#include <Wire.h>
void setup() {
  Serial.begin(115200); Wire.begin();
  int found = 0;
  for (byte addr = 1; addr < 127; addr++) { Wire.beginTransmission(addr); if (Wire.endTransmission() == 0) found++; }
  Serial.print("scan done "); Serial.println(found);
}
void loop() {}` },

  { name: 'typedef and unsigned and casts', expect: ['200', '65', 'A', '4'], code: `
typedef unsigned long ulong;
typedef struct { int a; int b; } Pair;
ulong t = 200;
void setup() {
  Serial.begin(115200);
  Serial.println(t);
  Serial.println(int('A'));
  Serial.println(char(65));
  Pair p = {1, 3}; Serial.println(p.a + p.b);
}
void loop() {}` },

  { name: 'ternary, compound ops, booleans', expect: ['even', '12', '1', '0'], code: `
void setup() {
  Serial.begin(115200);
  int n = 4; Serial.println(n % 2 == 0 ? "even" : "odd");
  int x = 3; x *= 4; Serial.println(x);
  bool ok = true; Serial.println(ok);
  bool no = !ok; Serial.println(no);
}
void loop() {}` },

  { name: 'serialEvent', input: 'z', expect: ['event z'], code: `
void setup() { Serial.begin(115200); }
void loop() {}
void serialEvent() { char c = Serial.read(); Serial.print("event "); Serial.println(c); }` },

  { name: 'ESP.restart runs setup again', expect: ['boot', 'boot'], code: `
int boots = 0;
void setup() { Serial.begin(115200); Serial.println("boot"); }
void loop() { delay(10); if (millis() > 20) { static bool done = false; if (!done) { done = true; ESP.restart(); } } }` },

  { name: 'FreeRTOS vTaskDelay', expect: ['after'], code: `
void setup() { Serial.begin(115200); vTaskDelay(10 / portTICK_PERIOD_MS); Serial.println("after"); }
void loop() {}` },

  { name: 'out-of-class methods', expect: ['area 12'], code: `
class Rect {
  public:
    int w, h;
    Rect(int a, int b);
    int area();
};
Rect::Rect(int a, int b) { w = a; h = b; }
int Rect::area() { return w * h; }
Rect r(3, 4);
void setup() { Serial.begin(115200); Serial.print("area "); Serial.println(r.area()); }
void loop() {}` },

  { name: 'range for and auto', expect: ['6'], code: `
int v[] = {1, 2, 3};
void setup() { Serial.begin(115200); int s = 0; for (int x : v) s += x; auto t = s; Serial.println(t); }
void loop() {}` },

  // Official Arduino examples and common tutorial code, as students paste it.
  { name: 'Debounce (official)', expect: ['debounce ok'], code: `
const int buttonPin = 2;
const int ledPin = 13;
int ledState = HIGH;
int buttonState;
int lastButtonState = LOW;
unsigned long lastDebounceTime = 0;
unsigned long debounceDelay = 50;
void setup() { pinMode(buttonPin, INPUT); pinMode(ledPin, OUTPUT); digitalWrite(ledPin, ledState); Serial.begin(9600); Serial.println("debounce ok"); }
void loop() {
  int reading = digitalRead(buttonPin);
  if (reading != lastButtonState) { lastDebounceTime = millis(); }
  if ((millis() - lastDebounceTime) > debounceDelay) {
    if (reading != buttonState) { buttonState = reading; if (buttonState == HIGH) { ledState = !ledState; } }
  }
  digitalWrite(ledPin, ledState);
  lastButtonState = reading;
}` },

  { name: 'Smoothing (official)', board: 'uno', expect: ['avg ok'], code: `
const int numReadings = 10;
int readings[numReadings];
int readIndex = 0;
int total = 0;
int average = 0;
int inputPin = A0;
void setup() { Serial.begin(9600); for (int thisReading = 0; thisReading < numReadings; thisReading++) { readings[thisReading] = 0; } }
void loop() {
  total = total - readings[readIndex];
  readings[readIndex] = analogRead(inputPin);
  total = total + readings[readIndex];
  readIndex = readIndex + 1;
  if (readIndex >= numReadings) { readIndex = 0; }
  average = total / numReadings;
  if (average >= 0 && average <= 1023 && average == (int)average) { Serial.println("avg ok"); while (true) delay(100); }
  delay(1);
}` },

  { name: 'Fade (official)', board: 'uno', expect: ['fade ok'], code: `
int led = 9;
int brightness = 0;
int fadeAmount = 5;
void setup() { pinMode(led, OUTPUT); Serial.begin(9600); }
void loop() {
  analogWrite(led, brightness);
  brightness = brightness + fadeAmount;
  if (brightness <= 0 || brightness >= 255) { fadeAmount = -fadeAmount; }
  if (brightness == 255) { Serial.println("fade ok"); }
}` },

  { name: 'toneMelody with pitches.h', board: 'uno', expect: ['262', '250', '325'], code: `
#include "pitches.h"
int melody[] = { NOTE_C4, NOTE_G3, NOTE_G3, NOTE_A3, NOTE_G3, 0, NOTE_B3, NOTE_C4 };
int noteDurations[] = { 4, 8, 8, 4, 4, 4, 4, 4 };
void setup() {
  Serial.begin(9600);
  Serial.println(melody[0]);
  for (int thisNote = 0; thisNote < 8; thisNote++) {
    int noteDuration = 1000 / noteDurations[thisNote];
    if (thisNote == 0) Serial.println(noteDuration);
    tone(8, melody[thisNote], noteDuration);
    int pauseBetweenNotes = noteDuration * 1.30;
    if (thisNote == 0) Serial.println(pauseBetweenNotes);
    noTone(8);
  }
}
void loop() {}` },

  { name: 'StateChangeDetection (official)', expect: ['presses: 0'], code: `
const int buttonPin = 2;
int buttonPushCounter = 0;
int buttonState = 0;
int lastButtonState = 0;
void setup() { pinMode(buttonPin, INPUT); Serial.begin(9600); Serial.print("presses: "); Serial.println(buttonPushCounter); }
void loop() {
  buttonState = digitalRead(buttonPin);
  if (buttonState != lastButtonState) { if (buttonState == HIGH) { buttonPushCounter++; Serial.println("on"); } else { Serial.println("off"); } delay(50); }
  lastButtonState = buttonState;
  if (buttonPushCounter % 4 == 0) { }
}` },

  { name: 'float joined into a String', expect: ['T: 21.50 C', 'avg=2.50'], code: `
float t = 21.5;
void setup() {
  Serial.begin(115200);
  Serial.println("T: " + String(t) + " C");
  float avg = 5 / 2.0;
  String s = "avg="; s += avg; Serial.println(s);
}
void loop() {}` },

  { name: 'char pointers and arrays of names', expect: ['hello', 'b', 'two', '3'], code: `
void say(const char* msg) { Serial.println(msg); }
const char* names[] = {"one", "two", "three"};
char letters[3][4] = {"a", "b", "c"};
void setup() {
  Serial.begin(115200);
  say("hello");
  Serial.println(letters[1]);
  Serial.println(names[1]);
  Serial.println(sizeof(names) / sizeof(names[0]));
}
void loop() {}` },

  { name: 'array parameters', expect: ['10', '4'], code: `
int sum(int arr[], int len) { int s = 0; for (int i = 0; i < len; i++) s += arr[i]; return s; }
int biggest(int *a, int n) { int m = a[0]; for (int i = 1; i < n; i++) if (a[i] > m) m = a[i]; return m; }
int data[] = {1, 2, 3, 4};
void setup() { Serial.begin(115200); Serial.println(sum(data, 4)); Serial.println(biggest(data, 4)); }
void loop() {}` },

  { name: 'functions returning String and bool', expect: ['Hi Ann', 'adult'], code: `
String greet(String n) { return "Hi " + n; }
bool isAdult(int age) { return age >= 18; }
void setup() { Serial.begin(115200); Serial.println(greet("Ann")); if (isAdult(20)) Serial.println("adult"); }
void loop() {}` },

  { name: 'while(!Serial) and for(;;)', expect: ['ready', 'out'], code: `
void setup() {
  Serial.begin(115200);
  while (!Serial) { ; }
  Serial.println("ready");
  int n = 0;
  for (;;) { n++; if (n > 3) break; }
  Serial.println("out");
}
void loop() {}` },

  { name: 'traffic light state machine', expect: ['RED', 'GREEN'], code: `
enum State { RED_S, GREEN_S, YELLOW_S };
State state = RED_S;
unsigned long changed = 0;
const char* label(State s) { switch (s) { case RED_S: return "RED"; case GREEN_S: return "GREEN"; default: return "YELLOW"; } }
void setup() { Serial.begin(115200); Serial.println(label(state)); }
void loop() {
  if (millis() - changed > 40) { changed = millis(); state = (State)((state + 1) % 3); if (state == GREEN_S) Serial.println(label(state)); }
}` },

  { name: 'memset, F() and print with base', expect: ['flash text', '0', '7F'], code: `
char buf[8];
void setup() {
  Serial.begin(115200);
  Serial.println(F("flash text"));
  memset(buf, 0, sizeof(buf));
  Serial.println(strlen(buf));
  Serial.println(127, HEX);
}
void loop() {}` },

  { name: 'long maths with suffixes', board: 'uno', expect: ['100000', '3600000'], code: `
void setup() { Serial.begin(9600); long a = 100000L; Serial.println(a); unsigned long hour = 60UL * 60UL * 1000UL; Serial.println(hour); }
void loop() {}` },

  { name: 'nested struct and copy', expect: ['5', '1'], code: `
struct Pos { int x; int y; };
struct Robot { String name; Pos at; };
void setup() {
  Serial.begin(115200);
  Robot r; r.name = "R1"; r.at.x = 5;
  Serial.println(r.at.x);
  Pos a = {1, 2}; Pos b = a; b.x = 9; Serial.println(a.x);
}
void loop() {}` },

  { name: 'OLED text demo', expect: ['oled done'], code: `
#include <SPI.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
#define OLED_RESET -1
#define SCREEN_ADDRESS 0x3C
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, OLED_RESET);
void setup() {
  Serial.begin(9600);
  if (!display.begin(SSD1306_SWITCHCAPVCC, SCREEN_ADDRESS)) { Serial.println(F("SSD1306 allocation failed")); }
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0, 0);
  display.println(F("Hello, world!"));
  display.setTextColor(SSD1306_BLACK, SSD1306_WHITE);
  display.println(3.141592);
  display.setTextSize(2);
  display.setTextColor(SSD1306_WHITE);
  display.print(F("0x")); display.println(0xDEADBEEF, HEX);
  display.display();
  display.startscrollright(0x00, 0x0F);
  delay(20);
  display.stopscroll();
  display.invertDisplay(true);
  Serial.println("oled done");
}
void loop() {}` },

  { name: 'custom font', expect: ['font ok'], code: `
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <Fonts/FreeSans9pt7b.h>
Adafruit_SSD1306 display(128, 64, &Wire, -1);
void setup() { Serial.begin(115200); display.begin(SSD1306_SWITCHCAPVCC, 0x3C); display.setFont(&FreeSans9pt7b); display.setCursor(0, 20); display.print("Hi"); display.setFont(); display.display(); Serial.println("font ok"); }
void loop() {}` },

  { name: 'ESP32 sketch with ESP functions', expect: ['heap ok', 'chip ESP32-D0WDQ6'], code: `
void setup() { Serial.begin(115200); if (ESP.getFreeHeap() > 1000) Serial.println("heap ok"); Serial.printf("chip %s\\n", ESP.getChipModel()); }
void loop() {}` },

  // Refused with a clear message:
  { name: 'LCD library refused', error: 'needs a 16×2 I2C LCD', code: `
#include <LiquidCrystal_I2C.h>
void setup() {}
void loop() {}` },
  { name: 'WiFi refused', error: 'Wi-Fi', code: `
#include <WiFi.h>
void setup() {}
void loop() {}` },
  { name: 'unknown library refused', error: 'does not know the FooBar.h library', code: `
#include <FooBar.h>
void setup() {}
void loop() {}` },
  { name: 'reference parameter refused', error: 'reference parameters', code: `
void swap(int &a, int &b) { int t = a; a = b; b = t; }
void setup() {}
void loop() {}` },
  { name: 'missing loop refused', error: 'void loop()', code: `void setup() {}` },
];
