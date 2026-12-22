import React, { useMemo } from "react";
import { View, Text, StyleSheet } from "react-native";
import { generateQRMatrix } from "../utils/qrMatrix";
import { COLORS } from "../constants/theme";

// Ve ma QR bang cac thanh View ngang (gop cac o den lien tiep de nhe & sac net).
// KHONG can cai react-native-svg hay thu vien native khac -> chay on dinh moi ban Expo Go!
export default function QRCodeView({ value, targetSize = 220, quietZone = 3 }) {
  const qrData = useMemo(() => {
    try {
      const { matrix, size, version } = generateQRMatrix(value);
      const totalModules = size + quietZone * 2;
      const cellSize = Math.max(3, Math.floor(targetSize / totalModules));
      const actualSize = totalModules * cellSize;

      const rows = matrix.map((row) => {
        const runs = [];
        let start = -1;
        for (let c = 0; c <= row.length; c++) {
          const isDark = c < row.length && row[c] === 1;
          if (isDark && start === -1) {
            start = c;
          } else if (!isDark && start !== -1) {
            runs.push({ start, len: c - start });
            start = -1;
          }
        }
        return runs;
      });

      return { rows, cellSize, actualSize, version, error: null };
    } catch (err) {
      return {
        rows: [],
        cellSize: 0,
        actualSize: 0,
        version: 0,
        error: err.message,
      };
    }
  }, [value, targetSize, quietZone]);

  if (qrData.error) {
    return (
      <View style={styles.errorBox}>
        <Text style={styles.errorText}>Không tạo được QR: {qrData.error}</Text>
      </View>
    );
  }

  const { rows, cellSize, actualSize } = qrData;
  const pad = quietZone * cellSize;

  return (
    <View
      style={[
        styles.wrapper,
        {
          width: actualSize,
          height: actualSize,
          padding: pad,
        },
      ]}
      accessibilityLabel="Mã QR thanh toán VietQR"
    >
      {rows.map((runs, rIdx) => (
        <View key={rIdx} style={{ height: cellSize, position: "relative" }}>
          {runs.map((run, idx) => (
            <View
              key={idx}
              style={{
                position: "absolute",
                left: run.start * cellSize,
                top: 0,
                width: run.len * cellSize,
                height: cellSize,
                backgroundColor: "#000000",
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  errorBox: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: COLORS.dangerLight,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
  },
});
