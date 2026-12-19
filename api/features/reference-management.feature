Feature: Reference management

  Background:
    Given an empty catalogue

  Scenario: Copies cannot go below the committed copies
    Given a reference with 4 copies of which 3 are committed
    When the librarian sets the copies to 2
    Then the change is refused with "COPIES_BELOW_COMMITTED" and committed 3
    And the reference has 4 copies

  Scenario: Copies can go down to the committed copies
    Given a reference with 4 copies of which 3 are committed
    When the librarian sets the copies to 3
    Then the change is accepted
    And the reference has 3 copies

  Scenario: A reference with committed copies cannot be deleted
    Given a reference with 4 copies of which 1 are committed
    When the librarian deletes the reference
    Then the change is refused with "REFERENCE_IN_USE" and committed 1
    And the reference is still in the catalogue

  Scenario: A reference without committed copies can be deleted
    Given a reference with 4 copies of which 0 are committed
    When the librarian deletes the reference
    Then the change is accepted
    And the reference is no longer in the catalogue
