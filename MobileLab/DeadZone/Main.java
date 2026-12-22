package lab;

import android.Manifest.permission;
import android.graphics.*;
import android.location.*;
import android.os.*;
import android.telephony.*;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.*;

public class Main extends Lab implements LocationListener {
  LocationManager gps;
  TelephonyManager radio;
  Button toggle;
  boolean running;
  MapView map;
  TextView summary;
  ArrayList<Point> points = new ArrayList<>();
  File log;

  static class Point {
    double lat, lon;
    int db;
    String row;

    Point(String s) {
      row = s;
      String[] f = s.split(",");
      lat = Double.parseDouble(f[1]);
      lon = Double.parseDouble(f[2]);
      db = Integer.parseInt(f[5]);
    }
  }

  public void onCreate(Bundle b) {
    super.onCreate(b);
    screen(
        "02   •   RADIO",
        "DeadZone",
        "Walk a route outdoors. Keep this screen open to pair GPS fixes with available cellular"
            + " readings.",
        0xff76caff);
    gps = getSystemService(LocationManager.class);
    radio = getSystemService(TelephonyManager.class);
    log = new File(getFilesDir(), "route.csv");
    say("Survey paused");
    map = new MapView();
    map.setBackground(box(0xff12233b));
    add(map, 260);
    summary = label("", 15, ink);
    label(
        "Green ≥ −95   •   Amber ≥ −110   •   Red below −110 dBm   •   Grey unavailable",
        13,
        muted);
    toggle =
        primary(
            "Start survey",
            () -> {
              if (running) stop();
              else start();
            });
    action(
        "Export CSV with coordinates",
        () -> {
          if (points.isEmpty()) {
            say("No samples yet");
            return;
          }
          stop();
          StringBuilder s =
              new StringBuilder("unix_ms,latitude,longitude,accuracy_m,radio,dbm,operator_code\n");
          for (Point p : points) s.append(p.row).append("\n");
          save(s.toString().getBytes(), "text/csv", "coverage.csv");
        });
    action(
        "Clear local history",
        () ->
            new android.app.AlertDialog.Builder(this)
                .setMessage("Erase all recorded points from this app?")
                .setPositiveButton(
                    "Erase",
                    (d, w) -> {
                      stop();
                      if (log.exists() && !log.delete()) {
                        say("Could not erase history");
                        return;
                      }
                      points.clear();
                      refresh();
                    })
                .setNegativeButton("Cancel", null)
                .show());
    label(
        "Stored on this device. Exported coordinates can reveal your route. A missing reading does"
            + " not prove a service outage.",
        14,
        muted);
    if (log.exists())
      try (BufferedReader r = new BufferedReader(new FileReader(log))) {
        String line;
        while ((line = r.readLine()) != null) points.add(new Point(line));
      } catch (Exception e) {
        say("Could not read all samples");
      }
    refresh();
  }

  void refresh() {
    int weak = 0, known = 0;
    for (Point p : points)
      if (p.db != 0) {
        known++;
        if (p.db < -110) weak++;
      }
    summary.setText(points.size() + " fixes   /   " + known + " readings   /   " + weak + " weak");
    map.invalidate();
  }

  void start() {
    if (checkSelfPermission(permission.ACCESS_FINE_LOCATION) != 0) {
      requestPermissions(
          new String[] {permission.ACCESS_COARSE_LOCATION, permission.ACCESS_FINE_LOCATION}, 8);
      return;
    }
    try {
      if (!gps.isProviderEnabled("gps")) {
        say("Enable location first.");
        return;
      }
      gps.requestLocationUpdates("gps", 4000, 0, this);
      running = true;
      toggle.setText("Pause survey");
      say("Waiting for GPS outdoors…");
    } catch (Exception e) {
      say("GPS unavailable");
    }
  }

  public void onRequestPermissionsResult(int r, String[] p, int[] g) {
    if (checkSelfPermission(permission.ACCESS_FINE_LOCATION) == 0) start();
    else say("Precise location is needed for a route.");
  }

  void stop() {
    if (running) {
      gps.removeUpdates(this);
      running = false;
      toggle.setText("Resume survey");
      say("Survey paused");
    }
  }

  protected void onPause() {
    stop();
    super.onPause();
  }

  public void onLocationChanged(Location l) {
    if (!running) return;
    if (points.size() >= 5000) {
      stop();
      say("Export and clear this survey before continuing.");
      return;
    }
    int db = 0;
    String tech = "unknown", op = "";
    try {
      op = radio.getNetworkOperator().replaceAll("[^0-9]", "");
      SignalStrength ss = radio.getSignalStrength();
      if (ss != null)
        for (CellSignalStrength c : ss.getCellSignalStrengths()) {
          int x = Survey.valid(c.getDbm());
          if (x == 0) continue;
          if (c instanceof CellSignalStrengthNr) {
            tech = "NR";
            db = x;
            break;
          }
          if (c instanceof CellSignalStrengthLte) {
            tech = "LTE";
            db = x;
          }
        }
    } catch (RuntimeException e) {
      tech = "unavailable";
    }
    String row =
        l.getTime()
            + ","
            + l.getLatitude()
            + ","
            + l.getLongitude()
            + ","
            + l.getAccuracy()
            + ","
            + tech
            + ","
            + db
            + ","
            + op;
    try (FileWriter f = new FileWriter(log, true)) {
      f.write(row + "\n");
    } catch (IOException e) {
      say("Could not store point");
      return;
    }
    points.add(new Point(row));
    refresh();
    say(
        (db == 0 ? "No LTE / NR reading" : tech + "   " + db + " dBm")
            + "   •   GPS ±"
            + Math.round(l.getAccuracy())
            + " m");
  }

  class MapView extends View {
    MapView() {
      super(Main.this);
    }

    protected void onDraw(Canvas c) {
      Paint p = new Paint(1);
      int w = getWidth(), h = getHeight();
      p.setColor(0xff243a54);
      for (int i = 0; i < 10; i++) {
        c.drawLine(i * w / 10, 0, i * w / 10, h, p);
        c.drawLine(0, i * h / 10, w, i * h / 10, p);
      }
      p.setColor(muted);
      p.setTextSize(dp(13));
      c.drawText("N ↑    /    GPS points", dp(14), dp(24), p);
      if (points.isEmpty()) {
        c.drawText("Your route will appear here", dp(14), h / 2, p);
        return;
      }
      Point a = points.get(0);
      double left = 0, right = 0, top = 0, bot = 0;
      for (Point q : points) {
        double x = Survey.east(q.lon, a.lon, a.lat), y = (q.lat - a.lat) * 111320;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.max(top, y);
        bot = Math.min(bot, y);
      }
      double scale =
          Math.min(
              (w - dp(44)) / Math.max(50, right - left), (h - dp(88)) / Math.max(50, top - bot));
      c.drawText("Width ≈ " + Math.round(w / scale) + " m", dp(14), h - dp(12), p);
      for (Point q : points) {
        p.setColor(Survey.color(q.db));
        c.drawCircle(
            (float) (w / 2 + scale * (Survey.east(q.lon, a.lon, a.lat) - (left + right) / 2)),
            (float) (h / 2 - scale * ((q.lat - a.lat) * 111320 - (bot + top) / 2)),
            dp(5),
            p);
      }
    }
  }
}
