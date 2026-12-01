"""Item lifecycle management using the State Pattern."""

from abc import ABC, abstractmethod


class InvalidStateTransition(Exception):
    """Raised when an item state does not allow an operation."""


class ItemState(ABC):

    @property
    @abstractmethod
    def name(self) -> str:
        pass

    def can_create_claim(self) -> bool:
        return False

    def match(self):
        raise InvalidStateTransition(
            "Item is not available for matching"
        )

    def approve_claim(self):
        raise InvalidStateTransition(
            "Item is no longer available"
        )

    def handover(self):
        raise InvalidStateTransition(
            "Item is not available for handover"
        )

    def close(self):
        raise InvalidStateTransition(
            "Item cannot be closed in its current state"
        )


class OpenState(ItemState):

    @property
    def name(self) -> str:
        return "open"

    def can_create_claim(self) -> bool:
        return True

    def match(self):
        return MatchedState()

    def approve_claim(self):
        return ClaimedState()

    def close(self):
        return ClosedState()


class MatchedState(ItemState):

    @property
    def name(self) -> str:
        return "matched"

    def can_create_claim(self) -> bool:
        return True

    def approve_claim(self):
        return ClaimedState()

    def close(self):
        return ClosedState()


class ClaimedState(ItemState):

    @property
    def name(self) -> str:
        return "claimed"

    def handover(self):
        return ReturnedState()


class ReturnedState(ItemState):

    @property
    def name(self) -> str:
        return "returned"

    def handover(self):
        raise InvalidStateTransition(
            "Item has already been returned"
        )


class ClosedState(ItemState):

    @property
    def name(self) -> str:
        return "closed"


class ItemContext:
    """Context that delegates behavior to the current item state."""

    STATES = {
        "open": OpenState,
        "matched": MatchedState,
        "claimed": ClaimedState,
        "returned": ReturnedState,
        "closed": ClosedState,
    }

    def __init__(self, status: str):
        if status not in self.STATES:
            raise ValueError(f"Unknown item status: {status}")

        self._state = self.STATES[status]()

    @property
    def status(self) -> str:
        return self._state.name

    def can_create_claim(self) -> bool:
        return self._state.can_create_claim()

    def match(self) -> str:
        self._state = self._state.match()
        return self.status

    def approve_claim(self) -> str:
        self._state = self._state.approve_claim()
        return self.status

    def handover(self) -> str:
        self._state = self._state.handover()
        return self.status

    def close(self) -> str:
        self._state = self._state.close()
        return self.status