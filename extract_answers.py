from pypdf import PdfReader

def extract_text(pdf_path):
    reader = PdfReader(pdf_path)
    text = ""
    for page in reader.pages:
        text += page.extract_text() + "\n"
    return text

if __name__ == "__main__":
    text = extract_text("delf-b1-tp-correcteur-coll-exemple1.pdf")
    with open("answers_content.txt", "w") as f:
        f.write(text)
    print("Answers extracted to answers_content.txt")
