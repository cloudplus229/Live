/** ภาพตกแต่ง ชื่อของขวัญต้องอยู่เป็นข้อความข้าง ๆ เสมอ */
export function GiftArt({ src, size = 48 }: { src: string; size?: number }) {
  // ภาพย่อขนาดไว้แล้ว และภาพเคลื่อนไหวจะหยุดนิ่งถ้าผ่านตัวย่อภาพของ Next
  return <img src={src} alt="" width={size} height={size} draggable={false} />;
}
