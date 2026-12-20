Feature: Top-up

  Scenario: A top-up through the mock provider credits the wallet once
    Given the member "anna" has a balance of "0.00" euros
    When "anna" tops up "20.00" euros through the mock provider
    Then the confirmation outcomes are "CREDITED,REPEATED"
    And "anna" has 1 top-up rows of "20.00" euros
    And the balance of "anna" is "20.00" euros

  Scenario: A confirmation after the member deleted the account is orphaned
    Given a member with 0 commitments and a balance of "0.00" euros
    And the member started a top-up of "20.00" euros
    And the member deletes the account with the right password
    When the provider confirms the top-up
    Then the confirmation outcomes are "ORPHANED"
    And the payment is ORPHANED
    And the member has no ledger rows

  Scenario: Deleting a member with a positive balance writes the account closure
    Given a member with 0 commitments and a balance of "7.00" euros
    When the member deletes the account with the right password
    Then the deletion is accepted
    And the member has an account closure row of "-7.00" euros
    And the stored balance is 0 cents
