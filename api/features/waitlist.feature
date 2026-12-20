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

  Scenario: The sweep promotes a member who became eligible while the copy stayed free
    Given the member "carl" has a balance of "1.00" euros
    And "carl" joins the waitlist
    And "anna" cancels the hold
    And "carl" tops up "5.00" euros through the mock provider
    When the waitlist sweep runs
    Then "carl" has a hold from the waitlist that expires 48 hours later
    And the waitlist entry of "carl" is "PROMOTED"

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

  Scenario: Raising the copies serves the waitlist
    Given the member "bob" has a balance of "5.00" euros
    And the member "dana" has a balance of "5.00" euros
    And "bob" joins the waitlist
    And "dana" joins the waitlist
    When the librarian sets the copies to 3
    Then the change is accepted
    And "bob" has a hold from the waitlist that expires 48 hours later
    And "dana" has a hold from the waitlist that expires 48 hours later
    And the reference has 0 members waiting
    And the reference has 0 free copies

  Scenario: Deleting a reference cancels its waitlist
    Given the member "carl" has a balance of "1.00" euros
    And the member "erin" has a balance of "1.00" euros
    And "carl" joins the waitlist
    And "erin" joins the waitlist
    And "anna" cancels the hold
    When the librarian deletes the reference
    Then the change is accepted
    And the waitlist entry of "carl" is "CANCELLED"
    And the waitlist entry of "erin" is "CANCELLED"
    And the waitlist entry of "carl" is closed at the business time
    And a waitlist-cancelled email is queued for "carl"
    And a waitlist-cancelled email is queued for "erin"

  Scenario: Deleting an account leaves every waitlist
    Given the member "carl" has a balance of "1.00" euros
    And "carl" has a password
    And "carl" joins the waitlist
    And the reference "9780140449136" has 1 copies and a retail price of "20.00" euros
    And "anna" holds the reference
    And "carl" joins the waitlist
    When "carl" deletes the account
    Then the deletion is accepted
    And "carl" has 2 waitlist entries, all "LEFT"
    And no reference has members waiting

  Scenario: Joining is refused while a copy is free
    Given "anna" cancels the hold
    And the member "bob" has a balance of "5.00" euros
    When "bob" joins the waitlist
    Then the join is refused with "COPY_AVAILABLE"
