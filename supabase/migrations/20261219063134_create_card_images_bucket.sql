-- 모아보드: 카드 사진 저장소
-- 사진은 card-images/<보드id>/<파일이름>.jpg 에 둔다. 누구나 볼 수 있고(공개 주소), 누구나 있는 보드 폴더에만 올릴 수 있고, 보드 주인만 지운다.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-images', 'card-images', true, 1048576, array['image/jpeg']);

-- 올리기: 첫 폴더 이름이 실제로 있는 보드의 id여야 한다
create policy "card images upload" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'card-images'
    and exists (
      select 1 from public.boards b
      where b.id::text = (storage.foldername(name))[1]
    )
  );

-- 지우기: 그 보드의 주인만 (카드를 지울 때 사진도 같이 지운다)
create policy "card images delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'card-images'
    and exists (
      select 1 from public.boards b
      where b.id::text = (storage.foldername(name))[1]
        and b.owner = (select auth.uid())
    )
  );

-- 읽기 정책은 일부러 만들지 않는다: 공개 버킷이라 사진 주소로는 누구나 볼 수 있지만, 파일 목록을 훑어볼 수는 없다.
