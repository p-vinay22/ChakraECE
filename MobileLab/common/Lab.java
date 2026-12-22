package lab;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.*;

public abstract class Lab extends Activity {
  LinearLayout root;
  TextView status;
  int ink = 0xfff1f5ff, muted = 0xffadc1db, accent;
  byte[] pending;

  int dp(int x) {
    return Math.round(x * getResources().getDisplayMetrics().density);
  }

  GradientDrawable box(int color) {
    GradientDrawable d = new GradientDrawable();
    d.setCornerRadius(dp(18));
    d.setColor(color);
    return d;
  }

  void add(View v, int h) {
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, h < 0 ? h : dp(h));
    p.bottomMargin = dp(12);
    root.addView(v, p);
  }

  TextView label(String s, int size, int color) {
    TextView v = new TextView(this);
    v.setText(s);
    v.setTextSize(size);
    v.setTextColor(color);
    v.setLineSpacing(dp(3), 1);
    add(v, -2);
    return v;
  }

  Button action(String s, Runnable r) {
    Button b = new Button(this);
    b.setText(s);
    b.setAllCaps(false);
    b.setTextSize(16);
    b.setTextColor(ink);
    b.setBackground(box(0xff1c304b));
    b.setOnClickListener(v -> r.run());
    add(b, 54);
    return b;
  }

  Button primary(String s, Runnable r) {
    Button b = action(s, r);
    b.setTextColor(0xff081325);
    b.setBackground(box(accent));
    return b;
  }

  void screen(String n, String name, String desc, int color) {
    accent = color;
    ScrollView sc = new ScrollView(this);
    sc.setBackgroundColor(0xff081325);
    root = new LinearLayout(this);
    root.setOrientation(1);
    int p = dp(20);
    root.setPadding(p, p, p, p);
    sc.addView(root);
    sc.setOnApplyWindowInsetsListener(
        (v, i) -> {
          Insets z =
              i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
          v.setPadding(z.left, z.top, z.right, z.bottom);
          return i;
        });
    getWindow().setDecorFitsSystemWindows(false);
    setContentView(sc);
    TextView id = label("CHAKRA   /   " + n, 12, accent);
    id.setLetterSpacing(.15f);
    label(name, 36, ink).setTypeface(Typeface.DEFAULT_BOLD);
    label(desc, 15, muted);
    status = label("Ready", 15, ink);
    status.setPadding(p, p, p, p);
    status.setBackground(box(0xff12233b));
  }

  void say(String msg) {
    runOnUiThread(() -> status.setText(msg));
  }

  void pick(String type, int req, boolean many) {
    startActivityForResult(
        new Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(type)
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, many),
        req);
  }

  void save(byte[] data, String type, String name) {
    pending = data;
    startActivityForResult(
        new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(type)
            .putExtra(Intent.EXTRA_TITLE, name),
        99);
  }

  interface Job {
    void run() throws Exception;
  }

  volatile boolean busy;

  void job(Job j) {
    if (busy) {
      say("Wait for the current operation.");
      return;
    }
    busy = true;
    say("Working…");
    new Thread(
            () -> {
              try {
                j.run();
              } catch (Exception | OutOfMemoryError ex) {
                say("Could not finish • " + ex.getMessage());
              } finally {
                busy = false;
              }
            })
        .start();
  }

  protected void onActivityResult(int req, int code, Intent i) {
    super.onActivityResult(req, code, i);
    if (req == 99) {
      byte[] a = pending;
      pending = null;
      if (code != RESULT_OK) {
        say("Save cancelled");
        return;
      }
      if (a == null) {
        say("Please repeat the export.");
        return;
      }
      job(
          () -> {
            try (OutputStream out = getContentResolver().openOutputStream(i.getData())) {
              out.write(a);
            }
            say("Saved • " + a.length + " bytes");
          });
    }
  }
}
