Feature: Account deletion

  Background:
    Given an empty library

  Scenario: A member without commitments and with a zero balance deletes the account
    Given a member with 0 commitments and a balance of "0.00" euros
    When the member deletes the account with the right password
    Then the deletion is accepted
    And the member has no email and no password
    And the member is marked as deleted
    And the member has no session
    And the member has no password reset
    And the same email can sign up again

  Scenario: A member with an active hold or loan cannot delete the account
    Given a member with 1 commitments and a balance of "0.00" euros
    When the member deletes the account with the right password
    Then the deletion is refused with "HAS_COMMITMENTS" and commitments 1
    And the member is unchanged

  Scenario: A member with a negative balance cannot delete the account
    Given a member with 0 commitments and a balance of "-1.40" euros
    When the member deletes the account with the right password
    Then the deletion is refused with "NEGATIVE_BALANCE" and amount to top up 140 cents
    And the member is unchanged

  Scenario: Commitments are reported before the negative balance
    Given a member with 1 commitments and a balance of "-1.40" euros
    When the member deletes the account with the right password
    Then the deletion is refused with "HAS_COMMITMENTS" and commitments 1
    And the member is unchanged

  @ledger-closure-pending
  Scenario: A positive balance is forfeited
    Given a member with 0 commitments and a balance of "2.50" euros
    When the member deletes the account with the right password
    Then the deletion is accepted
    And the member is marked as deleted
    And the stored balance is 0 cents
