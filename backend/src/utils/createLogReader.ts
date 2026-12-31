const HEADER_BYTES = 8;
const SIZE_OFFSET = 4;
const NEWLINE = 0x0a;

/** Turns Docker's log stream into lines. A frame, a line or a letter can be split over several chunks. */
export function createLogReader(onLine: (line: string) => void): (chunk: Buffer) => void {
  let frames: Buffer = Buffer.alloc(0);
  let text: Buffer = Buffer.alloc(0);

  return (chunk) => {
    frames = Buffer.concat([frames, chunk]);
    while (frames.length >= HEADER_BYTES) {
      const end = HEADER_BYTES + frames.readUInt32BE(SIZE_OFFSET);
      if (frames.length < end) break;
      text = Buffer.concat([text, frames.subarray(HEADER_BYTES, end)]);
      frames = frames.subarray(end);
    }
    let newline: number;
    while ((newline = text.indexOf(NEWLINE)) !== -1) {
      onLine(text.subarray(0, newline).toString('utf8'));
      text = text.subarray(newline + 1);
    }
  };
}
