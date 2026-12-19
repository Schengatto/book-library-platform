Feature: Place hold

  Scenario: A member holds a free copy and pays the hold fee
    Given a member with 0 commitments and a balance of "10.00" euros
    And a reference with 1 copies of which 0 are committed
    When the member places a hold on the reference
    Then the hold is accepted
    And the stored balance is 700 cents
    And the member now has 1 commitments
    And the reference has 1 committed copies
    And the hold fee row has balance after 700 cents
    And the hold ready email is pending with the book and the expiry

  Scenario: A member with 3 commitments cannot hold another book
    Given a member with 3 commitments and a balance of "10.00" euros
    And a reference with 1 copies of which 0 are committed
    When the member places a hold on the reference
    Then the hold is refused with "LIMIT_REACHED"

  Scenario: A member under the hold fee cannot hold
    Given a member with 0 commitments and a balance of "0.50" euros
    And a reference with 1 copies of which 0 are committed
    When the member places a hold on the reference
    Then the hold is refused with "BALANCE_TOO_LOW" and reason "BELOW_HOLD_FEE"

  Scenario: A member with a negative balance cannot hold
    Given a member with 0 commitments and a balance of "-1.00" euros
    And a reference with 1 copies of which 0 are committed
    When the member places a hold on the reference
    Then the hold is refused with "BALANCE_TOO_LOW" and reason "NEGATIVE"

  Scenario: A hold on a reference without a free copy is refused and nothing is charged
    Given a member with 0 commitments and a balance of "10.00" euros
    And a reference with 1 copies of which 1 are committed
    When the member places a hold on the reference
    Then the hold is refused with "NO_COPY_AVAILABLE"
    And the stored balance is 1000 cents
    And the member now has 0 commitments

  Scenario: A second hold of the same reference is refused and rolled back
    Given a member with 0 commitments and a balance of "10.00" euros
    And a reference with 2 copies of which 0 are committed
    When the member places a hold on the reference
    And the member places a hold on the reference
    Then the hold is refused with "ALREADY_HAS_REFERENCE"
    And the stored balance is 700 cents
    And the member now has 1 commitments
    And the reference has 1 committed copies

  Scenario: A member who holds the last copy and asks again is told they already have it
    Given a member with 0 commitments and a balance of "10.00" euros
    And a reference with 1 copies of which 0 are committed
    When the member places a hold on the reference
    And the member places a hold on the reference
    Then the hold is refused with "ALREADY_HAS_REFERENCE"
    And the stored balance is 700 cents
    And the reference has 1 committed copies

  Scenario: A hold on an unknown reference is refused
    Given a member with 0 commitments and a balance of "10.00" euros
    When the member places a hold on an unknown reference
    Then the hold is refused with "NOT_FOUND"
    And the stored balance is 1000 cents
