const test = require('node:test');
const assert = require('node:assert/strict');
const {
  setSocketServer,
  clearSocketServer,
  notifyLocationAlert,
  notifyAdminsOfReport,
  notifyPublicChatMessage,
} = require('./realtimeNotificationService');
const alertNotificationService = require('./alertNotificationService');

test('alert notifications target only the location room', (context) => {
  const calls = [];
  const originalDispatcher = alertNotificationService.dispatchAlertNotifications;
  alertNotificationService.dispatchAlertNotifications = async () => ({
    emailCount: 0,
    pushCount: 0,
  });
  setSocketServer({
    to(room) {
      return {
        emit(eventName, payload) {
          calls.push({ room, eventName, payload });
        },
      };
    },
  });
  context.after(() => {
    clearSocketServer();
    alertNotificationService.dispatchAlertNotifications = originalDispatcher;
  });

  const alert = { locationId: { _id: 'location-123' }, severity: 'high' };
  notifyLocationAlert(alert, 'alert:created');

  assert.deepEqual(calls, [
    {
      room: 'location:location-123',
      eventName: 'alert:created',
      payload: alert,
    },
    {
      room: 'alerts:public',
      eventName: 'alert:published',
      payload: alert,
    },
  ]);
});

test('new-report notifications go to admins with a minimal payload', (context) => {
  const calls = [];
  setSocketServer({
    to(room) {
      return {
        emit(eventName, payload) {
          calls.push({ room, eventName, payload });
        },
      };
    },
  });
  context.after(clearSocketServer);

  notifyAdminsOfReport({
    _id: 'report-123',
    reportType: 'flooding',
    location: { district: 'Test District' },
    verificationStatus: 'pending',
    createdAt: new Date('2026-12-25T12:00:00.000Z'),
    description: 'This report description is intentionally not sent to the socket room.',
    userId: 'user-123',
  });

  assert.equal(calls[0].room, 'admins');
  assert.equal(calls[0].eventName, 'report:new');
  assert.deepEqual(Object.keys(calls[0].payload).sort(), [
    'createdAt',
    'location',
    'reportId',
    'reportType',
    'verificationStatus',
  ]);
});

test('public chat messages are broadcast to the shared room', (context) => {
  const calls = [];
  setSocketServer({
    to(room) {
      return {
        emit(eventName, payload) {
          calls.push({ room, eventName, payload });
        },
      };
    },
  });
  context.after(clearSocketServer);

  const message = {
    _id: 'message-123',
    conversationId: 'public-room-123',
    messageContent: 'Flooding near the bridge',
  };
  notifyPublicChatMessage(message);

  assert.deepEqual(calls, [{
    room: 'chat:public',
    eventName: 'chat:message',
    payload: { message },
  }]);
});
