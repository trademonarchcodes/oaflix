import {test} from "node:test";
import assert from "node:assert/strict";
import {isApproved,isReleased,canStream,progressKey} from "../viewer-access.mjs";
const NOW=Date.parse("2026-12-19T12:00:00Z");
const title={id:"movie",content_type:"movie",is_published:true,moderation_status:"approved",archived_at:null,release_date:"2026-12-18T00:00:00Z",video_path:"object"};
const series={...title,id:"series",content_type:"series",video_path:null};
const episode={...title,id:"episode",content_type:"episode",parent_content_id:"series"};
test("unpublished, pending, archived and absent titles fail closed",()=>{
 for(const m of [null,{...title,is_published:false},{...title,moderation_status:"pending"},{...title,archived_at:"2026-12-18"}]){
  assert.equal(isApproved(m),false);assert.equal(canStream(m,[],NOW),false);
 }
});
test("release dates, including invalid dates, gate streaming",()=>{
 assert.equal(canStream(title,[],NOW),true);
 assert.equal(canStream({...title,release_date:"2026-12-20"},[],NOW),false);
 assert.equal(canStream({...title,release_date:"invalid"},[],NOW),false);
});
test("series episode inherits the parent's release and approval",()=>{
 assert.equal(canStream(episode,[series],NOW),true);
 assert.equal(canStream(episode,[{...series,release_date:"2026-12-20"}],NOW),false);
 assert.equal(canStream(episode,[{...series,is_published:false}],NOW),false);
 assert.equal(canStream(episode,[],NOW),false);
 assert.equal(canStream(episode,[{...series,content_type:"movie"}],NOW),false);
});
test("movie parts also require a released approved parent",()=>{
 const part={...episode,content_type:"movie_part",parent_content_id:title.id};
 assert.equal(canStream(part,[title],NOW),true);
 assert.equal(canStream(part,[{...title,archived_at:"2026-12-18"}],NOW),false);
 assert.equal(canStream(part,[{...title,release_date:"2026-12-20"}],NOW),false);
});
test("series containers and absent media cannot be streamed",()=>{
 assert.equal(isReleased(series,[series],NOW),true);
 assert.equal(canStream(series,[series],NOW),false);
 assert.equal(canStream({...title,video_path:null},[],NOW),false);
});
test("local playback progress is scoped by account, title and type",()=>{
 assert.notEqual(progressKey("a","movie"),progressKey("b","movie"));
 assert.notEqual(progressKey("a","movie"),progressKey("a","movie","duration"));
 assert.notEqual(progressKey("a","movie"),progressKey("a","other"));
});
