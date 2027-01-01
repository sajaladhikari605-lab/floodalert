package com.hwbt.floodalert;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.wifi.p2p.WifiP2pConfig;
import android.net.wifi.p2p.WifiP2pDevice;
import android.net.wifi.p2p.WifiP2pDeviceList;
import android.net.wifi.p2p.WifiP2pInfo;
import android.net.wifi.p2p.WifiP2pManager;
import android.os.Build;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.PrintWriter;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(
    name = "OfflineChat",
    permissions = {
        @Permission(alias = "location", strings = {
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
        }),
        @Permission(alias = "nearbyWifi", strings = { "android.permission.NEARBY_WIFI_DEVICES" })
    }
)
public class OfflineChatPlugin extends Plugin {
    private static final int CHAT_PORT = 45871;

    private final ExecutorService executor = Executors.newCachedThreadPool();
    private final Map<Socket, PrintWriter> clientWriters = new ConcurrentHashMap<>();
    private WifiP2pManager manager;
    private WifiP2pManager.Channel channel;
    private BroadcastReceiver receiver;
    private volatile ServerSocket serverSocket;
    private volatile Socket clientSocket;
    private volatile PrintWriter clientWriter;
    private volatile boolean serverStarting;
    private volatile boolean clientConnecting;
    private volatile boolean hosting;
    private volatile String roomId;
    private volatile String peerId;
    private volatile String displayName;

    @Override
    public void load() {
        manager = (WifiP2pManager) getContext().getSystemService(Context.WIFI_P2P_SERVICE);
        if (manager == null) {
            emitError("Wi-Fi Direct is not available on this device.");
            return;
        }

        channel = manager.initialize(getContext(), Looper.getMainLooper(), () -> emitError("Wi-Fi Direct was disconnected."));
        IntentFilter filter = new IntentFilter();
        filter.addAction(WifiP2pManager.WIFI_P2P_STATE_CHANGED_ACTION);
        filter.addAction(WifiP2pManager.WIFI_P2P_PEERS_CHANGED_ACTION);
        filter.addAction(WifiP2pManager.WIFI_P2P_CONNECTION_CHANGED_ACTION);
        filter.addAction(WifiP2pManager.WIFI_P2P_THIS_DEVICE_CHANGED_ACTION);
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                String action = intent.getAction();
                if (WifiP2pManager.WIFI_P2P_PEERS_CHANGED_ACTION.equals(action)) {
                    requestPeers();
                } else if (WifiP2pManager.WIFI_P2P_CONNECTION_CHANGED_ACTION.equals(action)) {
                    requestConnectionInfo();
                } else if (WifiP2pManager.WIFI_P2P_STATE_CHANGED_ACTION.equals(action)) {
                    int state = intent.getIntExtra(WifiP2pManager.EXTRA_WIFI_STATE, -1);
                    if (state == WifiP2pManager.WIFI_P2P_STATE_DISABLED) {
                        closeSockets();
                        emitState("disconnected");
                    }
                }
            }
        };
        IntentFilterCompat.register(getContext(), receiver, filter);
    }

    @PluginMethod
    public void prepare(PluginCall call) {
        String alias = Build.VERSION.SDK_INT >= 33 ? "nearbyWifi" : "location";
        requestPermissionForAlias(alias, call, "permissionResult");
    }

    @com.getcapacitor.annotation.PermissionCallback
    private void permissionResult(PluginCall call) {
        String alias = Build.VERSION.SDK_INT >= 33 ? "nearbyWifi" : "location";
        if (getPermissionState(alias) != PermissionState.GRANTED) {
            call.reject("Nearby-device permission is required for offline chat.");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void startHost(PluginCall call) {
        if (!hasRequiredPermission(call)) return;
        if (manager == null || channel == null) {
            call.reject("Wi-Fi Direct is not available on this device.");
            return;
        }
        roomId = call.getString("roomId");
        peerId = call.getString("peerId");
        displayName = call.getString("displayName", "Community member");
        if (roomId == null || peerId == null) {
            call.reject("A local chat room and device identity are required.");
            return;
        }
        closeSockets();
        hosting = true;
        emitState("starting");
        try {
            manager.createGroup(channel, new WifiP2pManager.ActionListener() {
                @Override
                public void onSuccess() {
                    call.resolve();
                }

                @Override
                public void onFailure(int reason) {
                    hosting = false;
                    emitError("Could not start a nearby chat group. Check that Wi-Fi is enabled and try again.");
                    call.reject("Could not start a Wi-Fi Direct group (code " + reason + ").");
                }
            });
        } catch (SecurityException error) {
            hosting = false;
            call.reject("Nearby-device permission is required for offline chat.", error);
        }
    }

    @PluginMethod
    public void discover(PluginCall call) {
        if (!hasRequiredPermission(call)) return;
        if (manager == null || channel == null) {
            call.reject("Wi-Fi Direct is not available on this device.");
            return;
        }
        try {
            manager.discoverPeers(channel, new WifiP2pManager.ActionListener() {
                @Override
                public void onSuccess() {
                    emitState("discovering");
                    call.resolve();
                }

                @Override
                public void onFailure(int reason) {
                    call.reject("Could not search nearby devices (code " + reason + "). Check Wi-Fi and location services.");
                }
            });
        } catch (SecurityException error) {
            call.reject("Nearby-device permission is required for offline chat.", error);
        }
    }

    @PluginMethod
    public void connect(PluginCall call) {
        if (!hasRequiredPermission(call)) return;
        String address = call.getString("deviceAddress");
        peerId = call.getString("peerId");
        displayName = call.getString("displayName", "Community member");
        if (manager == null || channel == null || address == null || peerId == null) {
            call.reject("A nearby device and local identity are required.");
            return;
        }
        WifiP2pConfig config = new WifiP2pConfig();
        config.deviceAddress = address;
        try {
            manager.connect(channel, config, new WifiP2pManager.ActionListener() {
                @Override
                public void onSuccess() {
                    emitState("joining");
                    call.resolve();
                }

                @Override
                public void onFailure(int reason) {
                    call.reject("Could not join the nearby chat (code " + reason + ").");
                }
            });
        } catch (SecurityException error) {
            call.reject("Nearby-device permission is required for offline chat.", error);
        }
    }

    @PluginMethod
    public void send(PluginCall call) {
        JSObject message = call.getObject("message");
        if (message == null) {
            call.reject("A chat message is required.");
            return;
        }
        try {
            JSONObject frame = new JSONObject();
            frame.put("type", "message");
            frame.put("message", new JSONObject(message.toString()));
            if (hosting) {
                notifyMessage(message);
                broadcast(frame);
            } else {
                PrintWriter writer = clientWriter;
                if (writer == null || writer.checkError()) {
                    call.reject("The nearby host is not connected.");
                    return;
                }
                writeFrame(writer, frame);
            }
            call.resolve();
        } catch (JSONException error) {
            call.reject("Could not encode the offline chat message.", error);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        closeSockets();
        if (manager != null && channel != null) {
            try {
                manager.removeGroup(channel, new WifiP2pManager.ActionListener() {
                    @Override
                    public void onSuccess() {
                        emitState("stopped");
                        call.resolve();
                    }

                    @Override
                    public void onFailure(int reason) {
                        emitState("stopped");
                        call.reject("Could not close the Wi-Fi Direct group (code " + reason + ").");
                    }
                });
            } catch (SecurityException error) {
                call.reject("Nearby-device permission is required to stop the offline group.", error);
            }
        } else {
            emitState("stopped");
            call.resolve();
        }
    }

    @Override
    protected void handleOnDestroy() {
        closeSockets();
        if (receiver != null) {
            try {
                getContext().unregisterReceiver(receiver);
            } catch (IllegalArgumentException ignored) {
                // The receiver may already have been unregistered by Android.
            }
        }
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    private boolean hasRequiredPermission(PluginCall call) {
        String alias = Build.VERSION.SDK_INT >= 33 ? "nearbyWifi" : "location";
        if (getPermissionState(alias) == PermissionState.GRANTED) return true;
        call.reject("Call prepare before starting nearby offline chat.");
        return false;
    }

    private void requestPeers() {
        if (manager == null || channel == null) return;
        try {
            manager.requestPeers(channel, new WifiP2pManager.PeerListListener() {
                @Override
                public void onPeersAvailable(WifiP2pDeviceList peers) {
                    JSArray result = new JSArray();
                    for (WifiP2pDevice device : peers.getDeviceList()) {
                        JSObject item = new JSObject();
                        item.put("deviceName", device.deviceName);
                        item.put("deviceAddress", device.deviceAddress);
                        item.put("status", device.status);
                        result.put(item);
                    }
                    JSObject payload = new JSObject();
                    payload.put("peers", result);
                    notifyListeners("peers", payload);
                }
            });
        } catch (SecurityException error) {
            emitError("Nearby-device permission is required to find other chat participants.");
        }
    }

    private void requestConnectionInfo() {
        if (manager == null || channel == null) return;
        try {
            manager.requestConnectionInfo(channel, new WifiP2pManager.ConnectionInfoListener() {
                @Override
                public void onConnectionInfoAvailable(WifiP2pInfo info) {
                    if (!info.groupFormed) return;
                    if (info.isGroupOwner) {
                        hosting = true;
                        startServer();
                    } else {
                        hosting = false;
                        startClient(info.groupOwnerAddress.getHostAddress());
                    }
                }
            });
        } catch (SecurityException error) {
            emitError("Nearby-device permission is required to connect to the chat group.");
        }
    }

    private synchronized void startServer() {
        if (serverStarting || (serverSocket != null && !serverSocket.isClosed())) return;
        serverStarting = true;
        executor.execute(() -> {
            ServerSocket server = null;
            try {
                server = new ServerSocket(CHAT_PORT);
                serverSocket = server;
                emitState("connected");
                while (!server.isClosed()) {
                    Socket socket = server.accept();
                    executor.execute(() -> servePeer(socket));
                }
            } catch (IOException error) {
                if (hosting) emitError("The local chat host stopped unexpectedly.");
            } finally {
                if (serverSocket == server) serverSocket = null;
                serverStarting = false;
            }
        });
    }

    private void servePeer(Socket socket) {
        try {
            PrintWriter writer = new PrintWriter(socket.getOutputStream(), true);
            clientWriters.put(socket, writer);
            writeFrame(writer, createHelloFrame());
            readFrames(socket, true);
        } catch (IOException | JSONException error) {
            closePeer(socket);
        }
    }

    private synchronized void startClient(String hostAddress) {
        if (clientConnecting || (clientSocket != null && !clientSocket.isClosed())) return;
        clientConnecting = true;
        executor.execute(() -> {
            Socket socket = new Socket();
            try {
                socket.connect(new InetSocketAddress(hostAddress, CHAT_PORT), 10000);
                clientSocket = socket;
                clientWriter = new PrintWriter(socket.getOutputStream(), true);
                clientConnecting = false;
                writeFrame(clientWriter, createHelloFrame());
                emitState("connected");
                readFrames(socket, false);
            } catch (IOException | JSONException error) {
                try {
                    socket.close();
                } catch (IOException ignored) {
                    // The connection is already unusable.
                }
                clientConnecting = false;
                emitError("Could not connect to the nearby chat host. Try joining again.");
                emitState("disconnected");
            }
        });
    }

    private JSONObject createHelloFrame() throws JSONException {
        JSONObject frame = new JSONObject();
        frame.put("type", "hello");
        frame.put("roomId", roomId == null ? JSONObject.NULL : roomId);
        frame.put("peerId", peerId == null ? JSONObject.NULL : peerId);
        frame.put("displayName", displayName == null ? "Community member" : displayName);
        return frame;
    }

    private void readFrames(Socket socket, boolean hostSide) throws IOException {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(socket.getInputStream()))) {
            String line;
            while ((line = reader.readLine()) != null) {
                try {
                    JSONObject frame = new JSONObject(line);
                    String type = frame.optString("type");
                    if ("hello".equals(type)) {
                        if (!hostSide) {
                            roomId = frame.optString("roomId", null);
                            JSObject payload = new JSObject();
                            payload.put("roomId", roomId);
                            payload.put("hostName", frame.optString("displayName", "Community member"));
                            notifyListeners("room", payload);
                        } else {
                            JSObject payload = new JSObject();
                            payload.put("displayName", frame.optString("displayName", "Community member"));
                            payload.put("peerId", frame.optString("peerId", ""));
                            notifyListeners("peerJoined", payload);
                        }
                    } else if ("message".equals(type)) {
                        JSONObject message = frame.optJSONObject("message");
                        if (message != null) {
                            JSObject parsedMessage = new JSObject(message.toString());
                            if (hostSide) broadcast(frame);
                            notifyMessage(parsedMessage);
                        }
                    }
                } catch (JSONException error) {
                    emitError("A nearby device sent an invalid chat message.");
                }
            }
        } finally {
            closePeer(socket);
            if (!hostSide && socket == clientSocket) {
                clientSocket = null;
                clientWriter = null;
                clientConnecting = false;
                emitState("disconnected");
            }
        }
    }

    private void broadcast(JSONObject frame) {
        for (Map.Entry<Socket, PrintWriter> entry : clientWriters.entrySet()) {
            if (entry.getKey().isClosed() || entry.getValue().checkError()) {
                closePeer(entry.getKey());
            } else {
                writeFrame(entry.getValue(), frame);
            }
        }
    }

    private void writeFrame(PrintWriter writer, JSONObject frame) {
        synchronized (writer) {
            writer.println(frame.toString());
            writer.flush();
        }
    }

    private void notifyMessage(JSObject message) {
        JSObject payload = new JSObject();
        payload.put("message", message);
        notifyListeners("message", payload);
    }

    private void emitState(String state) {
        JSObject payload = new JSObject();
        payload.put("state", state);
        notifyListeners("state", payload);
    }

    private void emitError(String message) {
        JSObject payload = new JSObject();
        payload.put("message", message);
        notifyListeners("error", payload);
    }

    private void closePeer(Socket socket) {
        clientWriters.remove(socket);
        try {
            socket.close();
        } catch (IOException ignored) {
            // The peer is already disconnected.
        }
    }

    private void closeSockets() {
        hosting = false;
        ServerSocket server = serverSocket;
        serverSocket = null;
        if (server != null) {
            try {
                server.close();
            } catch (IOException ignored) {
                // The listener is already closed.
            }
        }
        for (Socket socket : clientWriters.keySet()) {
            closePeer(socket);
        }
        Socket client = clientSocket;
        clientSocket = null;
        clientWriter = null;
        if (client != null) {
            try {
                client.close();
            } catch (IOException ignored) {
                // The client is already disconnected.
            }
        }
    }

    private static final class IntentFilterCompat {
        private static void register(Context context, BroadcastReceiver receiver, IntentFilter filter) {
            ContextCompat.registerReceiver(context, receiver, filter, ContextCompat.RECEIVER_EXPORTED);
        }
    }
}
