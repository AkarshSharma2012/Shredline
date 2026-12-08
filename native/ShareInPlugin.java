package app.shredline.guitar;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Brings files and text shared from other apps into Shredline, and saves rendered
 * videos to the phone's Movies/Shredline folder.
 */
@CapacitorPlugin(name = "ShareIn")
public class ShareInPlugin extends Plugin {
    private static final int MAX_BYTES = 20 * 1024 * 1024;
    private static final List<JSObject> pending = new ArrayList<>();
    private static ShareInPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    /** Called by MainActivity for the launch intent and every new one. */
    static void handle(android.content.Context ctx, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        List<JSObject> items = new ArrayList<>();
        try {
            if (Intent.ACTION_SEND.equals(action)) {
                Uri stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if (stream != null) items.add(readUri(ctx, stream, intent.getType()));
                else {
                    CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
                    if (text != null) {
                        JSObject o = new JSObject();
                        o.put("text", text.toString());
                        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
                        if (subject != null) o.put("name", subject);
                        items.add(o);
                    }
                }
            } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
                ArrayList<Uri> uris = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (uris != null) for (Uri u : uris) items.add(readUri(ctx, u, intent.getType()));
            } else if (Intent.ACTION_VIEW.equals(action) && intent.getData() != null) {
                items.add(readUri(ctx, intent.getData(), intent.getType()));
            }
        } catch (Exception e) {
            // Unreadable or too big: the app shows nothing rather than a broken import.
            items.clear();
        }
        // Consume the intent so a rotation does not import it twice.
        intent.setAction(Intent.ACTION_MAIN);
        if (items.isEmpty()) return;
        if (instance != null && instance.hasListeners("shared")) {
            JSObject data = new JSObject();
            data.put("items", JSArray.from(items.toArray()));
            instance.notifyListeners("shared", data);
        } else {
            pending.addAll(items);
        }
    }

    private static JSObject readUri(android.content.Context ctx, Uri uri, String mime) throws Exception {
        ContentResolver cr = ctx.getContentResolver();
        String name = uri.getLastPathSegment();
        try (Cursor c = cr.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null) name = n;
            }
        } catch (Exception ignored) {
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (InputStream in = cr.openInputStream(uri)) {
            if (in == null) throw new Exception("unreadable");
            byte[] buf = new byte[65536];
            int r;
            while ((r = in.read(buf)) != -1) {
                out.write(buf, 0, r);
                if (out.size() > MAX_BYTES) throw new Exception("too big");
            }
        }
        JSObject o = new JSObject();
        o.put("name", name);
        o.put("mime", mime != null ? mime : cr.getType(uri));
        o.put("base64", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
        return o;
    }

    @PluginMethod
    public void getPending(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("items", JSArray.from(pending.toArray()));
        pending.clear();
        call.resolve(ret);
    }

    @PluginMethod
    public void saveToGallery(PluginCall call) {
        String path = call.getString("path");
        String name = call.getString("name", "shredline.mp4");
        String mime = call.getString("mime", "video/mp4");
        if (path == null) {
            call.reject("path is required");
            return;
        }
        try {
            File src = new File(Uri.parse(path).getPath());
            Uri saved;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Video.Media.DISPLAY_NAME, name);
                v.put(MediaStore.Video.Media.MIME_TYPE, mime);
                v.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Shredline");
                v.put(MediaStore.Video.Media.IS_PENDING, 1);
                ContentResolver cr = getContext().getContentResolver();
                saved = cr.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v);
                if (saved == null) throw new Exception("could not create the file");
                try (InputStream in = new FileInputStream(src); OutputStream out = cr.openOutputStream(saved)) {
                    copy(in, out);
                }
                v.clear();
                v.put(MediaStore.Video.Media.IS_PENDING, 0);
                cr.update(saved, v, null, null);
            } else {
                File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), "Shredline");
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("could not create Movies/Shredline");
                File dst = new File(dir, name);
                try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dst)) {
                    copy(in, out);
                }
                saved = Uri.fromFile(dst);
                getContext().sendBroadcast(new Intent(Intent.ACTION_MEDIA_SCANNER_SCAN_FILE, saved));
            }
            JSObject ret = new JSObject();
            ret.put("uri", saved.toString());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not save the video: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    private static void copy(InputStream in, OutputStream out) throws Exception {
        if (out == null) throw new Exception("no output");
        byte[] buf = new byte[65536];
        int r;
        while ((r = in.read(buf)) != -1) out.write(buf, 0, r);
    }
}
