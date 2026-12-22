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
  boolean chart = true;
  TextView summary;
  ArrayList<Point> points = new ArrayList<>();
  File log;

  static class Point {
    float x, y;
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
        "Find where your mobile signal is strongest. Check here or record an outdoor walk.",
        0xff76caff);
    gps = getSystemService(LocationManager.class);
    radio = getSystemService(TelephonyManager.class);
    log = new File(getFilesDir(), "route.csv");
    say("Survey paused");
    primary("Check signal here", () -> measure(null));
    action("How does this work?", this::help);
    map = new MapView();
    map.setBackground(box(0xff12233b));
    add(map, 190);
    action(
        "Switch chart / GPS route",
        () -> {
          chart = !chart;
          map.invalidate();
        });
    action("Find best or weakest point", this::places);
    summary = label("", 15, ink);
    label("Green • strong    Orange • moderate    Red • weak    Grey • unavailable", 13, muted);
    toggle =
        primary(
            "Start recording a walk",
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
    int good = 0, fair = 0, weak = 0, total = 0, best = -200, worst = 0;
    for (Point q : points)
      if (q.db != 0) {
        total += q.db;
        best = Math.max(best, q.db);
        worst = Math.min(worst, q.db);
        if (q.db < -110) weak++;
        else if (q.db < -95) fair++;
        else good++;
      }
    int n = good + fair + weak;
    summary.setText(
        n == 0
            ? "Start a walk or check your signal here."
            : good
                + " strong   •   "
                + fair
                + " moderate   •   "
                + weak
                + " weak\nBest "
                + best
                + "   /   Average "
                + Math.round((double) total / n)
                + "   /   Worst "
                + worst
                + " dBm");
    if (points.size() > n)
      summary.append("\n" + (points.size() - n) + " locations without a reading");
    if (!running)
      say(
          points.isEmpty()
              ? "Ready • check the signal anywhere"
              : "Paused   •   Last saved point\n" + describe(points.get(points.size() - 1)));
    map.invalidate();
  }

  String describe(Point p) {
    return new java.text.SimpleDateFormat("HH:mm:ss", Locale.getDefault())
            .format(new Date(Long.parseLong(p.row.split(",")[0])))
        + "   •   "
        + Survey.grade(p.db)
        + (p.db == 0 ? "" : "   " + p.db + " dBm  " + p.row.split(",")[4]);
  }

  void help() {
    new android.app.AlertDialog.Builder(this)
        .setTitle("How to read DeadZone")
        .setMessage(
            "1. Tap Check signal to see what your phone reports now. No GPS point is saved.\n\n"
                + "2. Start a walk outside and keep the app visible. A dot marks each GPS fix."
                + " Close dots can overlap, even if you are still.\n\n"
                + "3. Pause and switch to the signal chart. Taller bars mean stronger readings. Tap"
                + " a bar or dot for details.\n\n"
                + "−80 is stronger than −110 dBm. Green is strong, orange moderate, red weak. Grey"
                + " means Android gave no reading. These are rough categories, not a speed"
                + " test.\n\n"
                + "The route shows all saved walks. Export before clearing to start fresh.")
        .setPositiveButton("Got it", null)
        .show();
  }

  void places() {
    if (points.isEmpty()) {
      help();
      return;
    }
    String[] labels = {"Best signal", "Weakest signal", "Most recent"};
    new android.app.AlertDialog.Builder(this)
        .setTitle("Inspect a saved point")
        .setItems(
            labels,
            (d, i) -> {
              Point pick = i == 2 ? points.get(points.size() - 1) : null;
              if (i != 2)
                for (Point q : points)
                  if (q.db != 0 && (pick == null || (i == 0 ? q.db > pick.db : q.db < pick.db)))
                    pick = q;
              if (pick == null) {
                say("No measured signal yet");
                return;
              }
              details(pick);
            })
        .show();
  }

  void details(Point q) {
    String[] f = q.row.split(",");
    android.app.AlertDialog.Builder dialog =
        new android.app.AlertDialog.Builder(this)
            .setTitle(describe(q))
            .setMessage(
                new Date(Long.parseLong(f[0])).toString()
                    + "\nGPS accuracy ±"
                    + f[3]
                    + " m\n"
                    + q.lat
                    + ", "
                    + q.lon
                    + "\n\nOpening Maps shares this point with your map app.")
            .setNegativeButton("Close", null);
    dialog.setPositiveButton(
        "Open in Maps",
        (d, w) -> {
          try {
            String xy = q.lat + "," + q.lon;
            startActivity(
                new android.content.Intent(
                    android.content.Intent.ACTION_VIEW,
                    android.net.Uri.parse("geo:" + xy + "?q=" + xy)));
          } catch (Exception e) {
            say("No maps app found");
          }
        });
    dialog.show();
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
      refresh();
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
    measure(l);
  }

  void measure(Location l) {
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
    String reading =
        Survey.grade(db)
            + (db == 0 ? " • Android gave no LTE or 5G value" : " • " + tech + "  " + db + " dBm");
    if (l == null) {
      say("Current signal   /   " + reading + "\nNo location saved by this check");
      return;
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
    say(("Recording • " + reading) + "   •   GPS ±" + Math.round(l.getAccuracy()) + " m");
  }

  class MapView extends View {
    MapView() {
      super(Main.this);
    }

    public boolean onTouchEvent(MotionEvent e) {
      if (e.getAction() == MotionEvent.ACTION_UP) {
        performClick();
        Point best = null;
        double min = dp(28);
        for (Point q : points) {
          double dist = Math.hypot(q.x - e.getX(), chart ? 0 : q.y - e.getY());
          if (dist < min) {
            min = dist;
            best = q;
          }
        }
        if (best != null) details(best);
      }
      return true;
    }

    public boolean performClick() {
      super.performClick();
      return true;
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
      c.drawText(
          chart ? "Signal over time  •  tap a bar" : "N ↑   /   Tap a GPS point",
          dp(14),
          dp(24),
          p);
      if (points.isEmpty()) {
        c.drawText("Your route will appear here", dp(14), h / 2, p);
        return;
      }
      if (chart) {
        float step = (w - dp(30)) / (float) points.size();
        float floor = h - dp(34);
        for (int i = 0; i < points.size(); i++) {
          Point q = points.get(i);
          q.x = dp(15) + (i + .5f) * step;
          q.y =
              floor
                  - (h - dp(74))
                      * (q.db == 0 ? .035f : Math.min(1, Math.max(.06f, (q.db + 140) / 85f)));
          p.setColor(Survey.color(q.db));
          p.setStrokeWidth(Math.max(1, Math.min(dp(15), step * .72f)));
          c.drawLine(q.x, floor, q.x, q.y, p);
        }
        p.setColor(muted);
        c.drawText("Oldest", dp(12), h - dp(10), p);
        c.drawText("Latest", w - dp(60), h - dp(10), p);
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
              (w - dp(44)) / Math.max(12, right - left), (h - dp(88)) / Math.max(12, top - bot));
      c.drawText("Width ≈ " + Math.round(w / scale) + " m", dp(14), h - dp(12), p);
      for (Point q : points) {
        p.setColor(Survey.color(q.db));
        c.drawCircle(
            q.x = (float) (w / 2 + scale * (Survey.east(q.lon, a.lon, a.lat) - (left + right) / 2)),
            q.y = (float) (h / 2 - scale * ((q.lat - a.lat) * 111320 - (bot + top) / 2)),
            dp(5),
            p);
      }
    }
  }
}
