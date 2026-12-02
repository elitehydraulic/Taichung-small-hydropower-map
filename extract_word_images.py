# -*- coding: utf-8 -*-
"""
批次從「潛能點初評表」Word 檔 (.doc / .docx) 抽取套繪圖資，
並自動轉存為 Web GIS 圖台對應的 site_assets/<編號>/image_1.webp ~ image_4.webp
執行方式：將本腳本放在存放 01~18 初評表 Word 檔的資料夾中執行即可。
需求套件：pip install pillow pywin32 (若為 .docx 則不需 pywin32)
"""
import os
import re
import glob
import zipfile
from io import BytesIO
from PIL import Image

def convert_doc_to_docx_if_needed(folder):
    doc_files = [f for f in glob.glob(os.path.join(folder, "*.doc")) if not f.endswith(".docx")]
    if not doc_files:
        return
    try:
        import win32com.client
        word = win32com.client.Dispatch("Word.Application")
        word.Visible = False
        for doc_path in doc_files:
            abs_doc = os.path.abspath(doc_path)
            abs_docx = abs_doc + "x"
            if not os.path.exists(abs_docx):
                print(f"轉換格式：{os.path.basename(abs_doc)} -> .docx")
                doc = word.Documents.Open(abs_doc)
                doc.SaveAs2(abs_docx, FileFormat=16)  # wdFormatXMLDocument
                doc.Close()
        word.Quit()
    except Exception as e:
        print("若本機有 .doc 檔，請先在 Word 另存為 .docx 或安裝 pywin32：", e)

def extract_images_from_docx(folder="."):
    convert_doc_to_docx_if_needed(folder)
    docx_files = sorted(glob.glob(os.path.join(folder, "*.docx")))
    for docx_path in docx_files:
        fname = os.path.basename(docx_path)
        m = re.match(r"^(\d{2})", fname)
        if not m:
            continue
        prefix = m.group(1)
        out_dir = os.path.join(folder, "site_assets", prefix)
        os.makedirs(out_dir, exist_ok=True)

        with zipfile.ZipFile(docx_path, "r") as z:
            media_files = sorted(
                [n for n in z.namelist() if n.startswith("word/media/")],
                key=lambda s: int(re.search(r"(\d+)", os.path.basename(s)).group(1))
                if re.search(r"(\d+)", os.path.basename(s)) else 0
            )
            for idx, media_name in enumerate(media_files, start=1):
                img_bytes = z.read(media_name)
                img = Image.open(BytesIO(img_bytes)).convert("RGB")
                out_path = os.path.join(out_dir, f"image_{idx}.webp")
                img.save(out_path, "WEBP", quality=85)
            print(f"[{prefix}] 已匯出 {len(media_files)} 張套繪圖至 {out_dir}")

if __name__ == "__main__":
    extract_images_from_docx(".")
    print("全部套繪圖資匯出完成！請直接開啟 index.html 檢視。")
