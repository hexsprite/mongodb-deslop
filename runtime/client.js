import { Meteor } from "meteor/meteor";
import { Mongo } from "meteor/mongo";
const rows = new Mongo.Collection("probeRows");
const subscriptions = new Map();
let stubValue;
Meteor.methods({
  async rejectEdit() {
    await rows.updateAsync("a", { $set: { label: "draft" } });
    stubValue = rows.findOne("a")?.label;
  },
});
Meteor.startup(() => {
  window.probe = {
    call: async (name) => {
      try {
        return await Meteor.callAsync(name);
      } catch (error) {
        return { error: error.error, stubValue };
      }
    },
    subscribe: (name) =>
      new Promise((resolve, reject) => {
        subscriptions.set(
          name,
          Meteor.subscribe(name, {
            onReady: () => resolve(true),
            onStop: (e) => {
              if (e) reject(e);
            },
          }),
        );
      }),
    stop: (name) => subscriptions.get(name).stop(),
    snapshot: () => rows.find({}, { sort: { _id: 1 } }).fetch(),
    disconnect: () => Meteor.disconnect(),
    reconnect: () => Meteor.reconnect(),
    connected: () => Meteor.status().connected,
  };
});
