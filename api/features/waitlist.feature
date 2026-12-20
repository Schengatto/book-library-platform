Feature: Waitlist

  Background:
    Given the business time is 2027-03-10T09:00:00Z
    And the member "anna" has a balance of "10.00" euros
    And the reference "9780747532743" has 1 copies and a retail price of "20.00" euros
    And "anna" holds the reference

  Scenario: The first eligible member is promoted when a hold is cancelled
    Given the member "bob" has a balance of "5.00" euros
    And "bob" joins the waitlist
    When "anna" cancels the hold
    Then "bob" has a hold from the waitlist that expires 48 hours later
    And the balance of "bob" is "2.00" euros
    And a hold-ready email is queued for "bob"
    And the waitlist entry of "bob" is "PROMOTED"
    And the reference has 0 members waiting

  Scenario: An ineligible member is skipped and keeps the place
    Given the member "carl" has a balance of "1.00" euros
    And the member "bob" has a balance of "5.00" euros
    And "carl" joins the waitlist
    And 1 hours pass
    And "bob" joins the waitlist
    When "anna" cancels the hold
    Then "bob" has a hold from the waitlist that expires 48 hours later
    And the waitlist entry of "carl" is "WAITING"
    And "carl" waits at position 1

  Scenario: The copy stays free when nobody on the waitlist is eligible
    Given the member "carl" has a balance of "1.00" euros
    And "carl" joins the waitlist
    When "anna" cancels the hold
    Then the reference has 1 free copies
    And the waitlist entry of "carl" is "WAITING"

  Scenario: A member who places a hold online leaves the waitlist
    Given the member "carl" has a balance of "1.00" euros
    And "carl" joins the waitlist
    And "anna" cancels the hold
    And "carl" tops up "5.00" euros through the mock provider
    When "carl" places a hold on the reference
    Then the hold is accepted
    And the waitlist entry of "carl" is "LEFT"
    And the reference has 0 members waiting

  Scenario: A member at the commitment limit can join and is skipped on release
    Given the member "dora" has a balance of "10.00" euros
    And "dora" already has 3 commitments
    When "dora" joins the waitlist
    Then the join is accepted
    And "dora" has 3 commitments
    And the balance of "dora" is "10.00" euros
    When "anna" cancels the hold
    Then the waitlist entry of "dora" is "WAITING"
    And the reference has 1 free copies

  Scenario: Joining is refused while a copy is free
    Given "anna" cancels the hold
    And the member "bob" has a balance of "5.00" euros
    When "bob" joins the waitlist
    Then the join is refused with "COPY_AVAILABLE"
