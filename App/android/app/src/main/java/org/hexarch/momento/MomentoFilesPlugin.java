package org.hexarch.momento;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.widget.Toast;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Saves a file the page made itself (a photo downloaded from a selection: a blob: link, which Android's download
 * manager can't fetch). The page sends it in pieces (app-bridge.js): start, append..., finish. Photos go to
 * Pictures/Momento, so they show in the gallery; anything else to Downloads/Momento.
 */
@CapacitorPlugin(name = "MomentoFiles")
public class MomentoFilesPlugin extends Plugin {

    private static class Pending {
        OutputStream out;
        Uri uri;
        String name;
    }

    private final Map<String, Pending> pending = new HashMap<>();

    @PluginMethod
    public void start(PluginCall call) {
        String name = safeName(call.getString("name", "photo"));
        String mime = call.getString("mime", "application/octet-stream");
        boolean photo = mime.startsWith("image/");
        try {
            Pending p = new Pending();
            p.name = name;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver cr = getContext().getContentResolver();
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, (photo ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS) + "/Momento");
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri collection = photo ? MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) : MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                p.uri = cr.insert(collection, v);
                if (p.uri == null) throw new Exception("no place to save");
                p.out = cr.openOutputStream(p.uri);
            } else {
                // Android 8 and 9: the app's own folder (no storage permission needed)
                File dir = getContext().getExternalFilesDir(photo ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS);
                p.out = new FileOutputStream(new File(dir, name));
            }
            String id = UUID.randomUUID().toString();
            pending.put(id, p);
            JSObject ret = new JSObject();
            ret.put("id", id);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Couldn’t start saving the file", e);
        }
    }

    @PluginMethod
    public void append(PluginCall call) {
        Pending p = pending.get(call.getString("id", ""));
        if (p == null) { call.reject("Unknown file"); return; }
        try {
            p.out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            drop(call.getString("id", ""));
            call.reject("Couldn’t save the file", e);
        }
    }

    @PluginMethod
    public void finish(PluginCall call) {
        String id = call.getString("id", "");
        Pending p = pending.remove(id);
        if (p == null) { call.reject("Unknown file"); return; }
        try {
            p.out.close();
            if (p.uri != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                getContext().getContentResolver().update(p.uri, v, null, null);
            }
            final String name = p.name;
            getActivity().runOnUiThread(() -> Toast.makeText(getContext(), "Saved " + name, Toast.LENGTH_SHORT).show());
            call.resolve();
        } catch (Exception e) {
            call.reject("Couldn’t finish saving the file", e);
        }
    }

    @PluginMethod
    public void toast(PluginCall call) {
        final String text = call.getString("text", "");
        getActivity().runOnUiThread(() -> Toast.makeText(getContext(), text, Toast.LENGTH_SHORT).show());
        call.resolve();
    }

    private void drop(String id) {
        Pending p = pending.remove(id);
        if (p == null) return;
        try { p.out.close(); } catch (Exception ignored) {}
        if (p.uri != null) {
            try { getContext().getContentResolver().delete(p.uri, null, null); } catch (Exception ignored) {}
        }
    }

    private static String safeName(String name) {
        String n = name.replaceAll("[\\\\/:*?\"<>|\\u0000-\\u001f]", "_").trim();
        return n.isEmpty() ? "photo" : (n.length() > 120 ? n.substring(n.length() - 120) : n);
    }
}
