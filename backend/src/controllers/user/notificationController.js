const notificationSubscriptionService = require('../../services/notificationSubscriptionService');

const listSubscriptions = async (req, res) => res.status(200).json(
  await notificationSubscriptionService.listUserSubscriptions(req.user.id)
);

const updateSubscription = async (req, res) => res.status(200).json({
  subscription: await notificationSubscriptionService.updateUserSubscription(
    req.user.id,
    req.validated.params.locationId,
    req.body
  ),
});

const removeSubscription = async (req, res) => res.status(200).json({
  subscription: await notificationSubscriptionService.removeUserSubscription(
    req.user.id,
    req.validated.params.locationId
  ),
});

module.exports = {
  listSubscriptions,
  updateSubscription,
  removeSubscription,
};
