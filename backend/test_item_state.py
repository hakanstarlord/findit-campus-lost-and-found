import unittest

from item_state import ItemContext, InvalidStateTransition


class TestItemState(unittest.TestCase):

    def test_open_to_matched(self):
        item = ItemContext("open")
        self.assertEqual(item.match(), "matched")

    def test_open_to_claimed(self):
        item = ItemContext("open")
        self.assertEqual(item.approve_claim(), "claimed")

    def test_matched_to_claimed(self):
        item = ItemContext("matched")
        self.assertEqual(item.approve_claim(), "claimed")

    def test_claimed_to_returned(self):
        item = ItemContext("claimed")
        self.assertEqual(item.handover(), "returned")

    def test_open_to_closed(self):
        item = ItemContext("open")
        self.assertEqual(item.close(), "closed")

    def test_matched_to_closed(self):
        item = ItemContext("matched")
        self.assertEqual(item.close(), "closed")

    def test_claimed_cannot_close(self):
        item = ItemContext("claimed")
        with self.assertRaises(InvalidStateTransition):
            item.close()

    def test_returned_cannot_close(self):
        item = ItemContext("returned")
        with self.assertRaises(InvalidStateTransition):
            item.close()

    def test_closed_cannot_close(self):
        item = ItemContext("closed")
        with self.assertRaises(InvalidStateTransition):
            item.close()

    def test_open_cannot_handover(self):
        item = ItemContext("open")
        with self.assertRaises(InvalidStateTransition):
            item.handover()

    def test_returned_cannot_handover(self):
        item = ItemContext("returned")
        with self.assertRaises(InvalidStateTransition):
            item.handover()

    def test_closed_cannot_be_claimed(self):
        item = ItemContext("closed")
        with self.assertRaises(InvalidStateTransition):
            item.approve_claim()

    def test_claim_permissions(self):
        for status in ["open", "matched"]:
            self.assertTrue(
                ItemContext(status).can_create_claim()
            )

        for status in ["claimed", "returned", "closed"]:
            self.assertFalse(
                ItemContext(status).can_create_claim()
            )

    def test_full_lifecycle(self):
        item = ItemContext("open")
        self.assertEqual(item.match(), "matched")
        self.assertEqual(item.approve_claim(), "claimed")
        self.assertEqual(item.handover(), "returned")
        self.assertEqual(item.status, "returned")

    def test_invalid_status(self):
        with self.assertRaises(ValueError):
            ItemContext("invalid")


if __name__ == "__main__":
    unittest.main()