// The rules of "Day and time you would like" (public/assets/js/lib/gift-when.js). The opening hours here are made up for the test.
import test from "node:test";
import assert from "node:assert/strict";
import { dayName, weekdayOf, whenText, wishWhen, dayProblem, slotsFor, noTimesNote, lastDay, isoOf } from "../public/assets/js/lib/gift-when.js";

// 0 = Sunday ... 6 = Saturday: closed Sunday and Monday, Tuesday 9-12 and 14-18, Wednesday to Saturday 9-19
const hours = { 0: [], 1: [], 2: [["09:00", "12:00"], ["14:00", "18:00"]], 3: [["09:00", "19:00"]], 4: [["09:00", "19:00"]], 5: [["09:00", "19:00"]], 6: [["09:00", "13:00"]] };
const today = { y: 2026, m: 12, d: 30, minutes: 10 * 60 }; // Wednesday 30/12/2026, 10:00
const vacation = { enabled: true, start: { y: 2027, m: 1, d: 4 }, back: { y: 2027, m: 1, d: 11 }, message: "" };
const rules = (over = {}) => ({ hours, vacation, today, minutes: 60, ...over });

test("weekday names and the text of a choice", () => {
  assert.equal(weekdayOf("2027-01-12"), 2);
  assert.equal(dayName("2027-01-12"), "Tuesday");
  assert.equal(whenText({ date: "2027-01-12", time: "14:00" }), "Tuesday 12/01/2027 at 14:00");
  assert.equal(whenText({ date: "2027-01-12", time: "" }), "Tuesday 12/01/2027 (any time that day)");
  assert.deepEqual(wishWhen({ when: [{ date: "2027-01-12" }] }), [{ date: "2027-01-12", time: "" }]);
  assert.deepEqual(wishWhen(null), []);
});

test("a day is refused with the reason: not real, past, too far, closed, on holiday", () => {
  assert.equal(dayProblem("2027-02-30", rules()), "Write the day as dd/mm/yyyy.");
  assert.equal(dayProblem("2026-12-29", rules()), "That day has passed.");
  assert.equal(dayProblem("2027-12-31", rules()), "Please choose a day within the next year.");
  assert.equal(dayProblem("2027-12-30", rules()), "", "a year ahead is the last day");
  assert.equal(dayProblem("2027-01-11", rules()), "Jessica is closed on Mondays.");
  assert.equal(dayProblem("2027-01-10", rules()), "Jessica is closed on Sundays.");
  assert.equal(dayProblem("2027-01-06", rules()), "Jessica is on holiday on that day.", "inside the holiday");
  assert.equal(dayProblem("2027-01-12", rules()), "", "the day she is back");
  assert.equal(dayProblem("2026-12-30", rules()), "", "today is allowed");
  assert.equal(dayProblem("2027-01-06", rules({ vacation: null })), "");
});

test("the start times leave room for the whole visit before Jessica closes, in her opening periods, every half hour", () => {
  assert.deepEqual(slotsFor("2027-01-12", rules({ minutes: 60 })), ["09:00", "09:30", "10:00", "10:30", "11:00", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00"]);
  assert.deepEqual(slotsFor("2027-01-12", rules({ minutes: 150 })), ["09:00", "09:30", "14:00", "14:30", "15:00", "15:30"], "2h30 must end by 12:00 or 18:00");
  assert.deepEqual(slotsFor("2027-01-16", rules({ minutes: 90 })), ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30"], "Saturday until 13:00");
  assert.equal(slotsFor("2027-01-12", rules({ minutes: null }))[0], "09:00", "an unknown length counts as half an hour");
  assert.deepEqual(slotsFor("2027-01-11", rules()), [], "closed day");
  assert.deepEqual(slotsFor("2027-01-06", rules()), [], "holiday");
});

test("today only offers times from an hour ahead", () => {
  assert.equal(slotsFor("2026-12-30", rules({ minutes: 60 }))[0], "11:00");
  assert.deepEqual(slotsFor("2026-12-30", rules({ today: { ...today, minutes: 18 * 60 + 10 } })), []);
  assert.equal(noTimesNote("2026-12-30", rules({ today: { ...today, minutes: 18 * 60 + 10 } })), "There are no more times today. Please choose another day.");
});

test("when the visit is longer than any opening period she is told", () => {
  assert.equal(noTimesNote("2027-01-12", rules({ minutes: 300 })), "Your treatments take 5h, which is longer than Jessica is open in one stretch that day.");
  assert.equal(noTimesNote("2027-01-12", rules({ minutes: 60 })), "");
  assert.equal(noTimesNote("2027-01-11", rules({ minutes: 300 })), "", "a closed day has its own message");
});

test("the last day she can ask for is a year from today", () => {
  assert.equal(lastDay(today), "2027-12-30");
  assert.equal(lastDay({ y: 2028, m: 2, d: 29 }), "2029-02-28");
  assert.equal(isoOf(today), "2026-12-30");
});
