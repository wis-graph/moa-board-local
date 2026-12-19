-- 사진 지우기(storage remove)는 select 권한도 필요하다.
-- 보드 주인에게만 자기 보드 폴더의 파일 목록을 보여 준다. 다른 사람은 여전히 목록을 볼 수 없고, 공개 주소로 사진만 본다.
create policy "card images owner list" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'card-images'
    and exists (
      select 1 from public.boards b
      where b.id::text = (storage.foldername(name))[1]
        and b.owner = (select auth.uid())
    )
  );
