# Change record: 0115 self-healing clears old limits again (REQ-116)

- The self-healing step that clears old rate limits named a column that does not exist, so it failed each time it ran. It now removes a count when its own window is over; a limit that still counts stays.
- Test: db/tests/44_self_heal.sql. Backward compatible. Schema marker 0115.
