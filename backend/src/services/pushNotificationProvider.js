let pushSender = null;

const setPushSender = (sender) => {
  if (sender !== null && typeof sender !== 'function') {
    throw new TypeError('Push notification sender must be a function or null');
  }
  pushSender = sender;
};

const hasPushSender = () => Boolean(pushSender);

const sendPushNotification = async (subscription, notification) => {
  if (!pushSender) {
    return false;
  }
  await pushSender(subscription, notification);
  return true;
};

module.exports = {
  setPushSender,
  hasPushSender,
  sendPushNotification,
};
