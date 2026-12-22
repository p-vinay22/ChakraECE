package lab;

class Survey {
  static String grade(int db) {
    return db == 0 ? "Unavailable" : db < -110 ? "Weak" : db < -95 ? "Moderate" : "Strong";
  }

  static int color(int db) {
    return db == 0 ? 0xffbbc1d1 : db < -110 ? 0xffff647e : db < -95 ? 0xffffba60 : 0xff60e5b5;
  }

  static double east(double lon, double base, double lat) {
    return (lon - base) * 111320 * Math.cos(Math.toRadians(lat));
  }

  static int valid(int db) {
    return db >= -160 && db <= -20 ? db : 0;
  }
}
