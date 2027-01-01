import { Meteor } from "meteor/meteor";
import { Mongo } from "meteor/mongo";

const rows = new Mongo.Collection("probeRows");
const ready = rows.createIndexAsync({ rank: 1, _id: 1 }, { name: "rank_order" });
Meteor.publish("window", function () {
  return rows.find(
    { visible: true },
    { sort: { rank: 1, _id: 1 }, limit: 2, fields: { rank: 1, label: 1 } },
  );
});
Meteor.publish("detail", function () {
  return rows.find({ _id: { $in: ["a", "outside"] } }, { fields: { detail: 1 } });
});
Meteor.publish("empty", function () {
  this.ready();
});

Meteor.methods({
  async setup() {
    await ready;
    await rows.removeAsync({});
    for (const id of ["a", "b", "c", "outside"]) {
      await rows.insertAsync({
        _id: id,
        rank: 1,
        visible: id !== "outside",
        label: id,
        detail: "detail" + id,
      });
    }
    const one = await rows.updateAsync({ visible: true }, { $set: { touched: true } });
    const all = await rows.updateAsync(
      { visible: true },
      { $set: { batch: true } },
      { multi: true },
    );
    const touched = await rows.find({ touched: true }).countAsync();
    const batch = await rows.find({ batch: true }).countAsync();
    const outside = await rows.findOneAsync("outside");
    const indexes = await rows.rawCollection().listIndexes().toArray();
    return {
      one,
      all,
      touched,
      batch,
      untouched: !outside.batch && !outside.touched,
      indexed: indexes.some((i) => i.name === "rank_order"),
      release: Meteor.release,
    };
  },
  async depart() {
    await rows.updateAsync("a", { $set: { visible: false } });
  },
  async restore() {
    await rows.updateAsync("a", { $set: { visible: true } });
  },
  async rejectEdit() {
    throw new Meteor.Error("rejected", "test rejection");
  },
  async partial() {
    await rows.updateAsync("a", { $set: { label: "committed" } });
    throw new Meteor.Error("interrupted", "test interruption");
  },
});
