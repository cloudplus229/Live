import { BannerForm } from "@/components/admin/banner-form";
import { DeleteButton } from "@/components/delete-button";
import { bannerUrl, listBanners, MAX_BANNERS } from "@/lib/banners";

export default async function Banners() {
  const banners = await listBanners();
  return (
    <>
      <header className="head"><div><h1>แบนเนอร์</h1><p className="muted">เลื่อนอยู่บนสุดของหน้าแรกบนโทรศัพท์ ภาพที่เพิ่มล่าสุดขึ้นก่อน มีได้ไม่เกิน {MAX_BANNERS} ภาพ</p></div></header>
      <section aria-label="เพิ่มแบนเนอร์"><h2>เพิ่มแบนเนอร์</h2><BannerForm /></section>
      <section aria-label="แบนเนอร์ที่แสดงอยู่">
        <h2>แสดงอยู่</h2>
        {banners.length === 0 ? <p className="muted">ยังไม่มีภาพ หน้าแรกใช้แบนเนอร์ในตัวของ Live ไปก่อน</p> : (
          <ul className="list">
            {banners.map((b) => (
              <li key={b.id}>
                <img className="banner-thumb" src={bannerUrl(b.id)} alt="" />
                <span className="grow"><strong>{b.title}</strong><br /><span className="small muted">{b.link ?? "ไม่มีลิงก์"}</span></span>
                <DeleteButton path={`/api/admin/banners/${b.id}`} label={`ลบ ${b.title}`} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
