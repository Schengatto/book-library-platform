import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import type { LibraryWorld } from "../support/world";

Given("the business time is {word}", function (this: LibraryWorld, instant: string) {
  this.clock.set(new Date(instant));
});

When("{int} hours pass", function (this: LibraryWorld, hours: number) {
  this.clock.advance({ hours });
});

Then("the business time should be {word}", function (this: LibraryWorld, instant: string) {
  assert.equal(this.clock.now().toISOString(), new Date(instant).toISOString());
});
