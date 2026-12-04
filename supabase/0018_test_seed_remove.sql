-- Removes the TEST data created by 0018_test_seed.sql. Real courses are not touched.
delete from quizzes where id = '00000000-0000-4000-8000-000000000003';
delete from batches where id = '00000000-0000-4000-8000-000000000002';
delete from courses where id = '00000000-0000-4000-8000-000000000001';
