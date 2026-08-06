import { Injectable } from '@angular/core';
import * as CryptoJS from 'crypto-js';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class CryptoService {
  // Clave secreta compartida de 32 caracteres (256 bits)
  private readonly secretKey = '12345678901234567890123456789012';

  /**
   * Encripta una cadena de texto en formato AES-256-CBC
   * Devuelve el IV (Hex) y la Data (Base64)
   */
  encrypt(plainText: string): { iv: string; data: string } {
    const key = CryptoJS.enc.Utf8.parse(this.secretKey);
    const iv = CryptoJS.lib.WordArray.random(16); // 16 bytes

    const encrypted = CryptoJS.AES.encrypt(plainText, key, {
      iv: iv,
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7
    });

    return {
      iv: CryptoJS.enc.Hex.stringify(iv),
      data: encrypted.toString() // String cifrado en base64
    };
  }

  /**
   * Desencripta un payload cifrado AES-256-CBC usando el IV y la Data
   */
  decrypt(ivHex: string, cipherText: string): string {
    const key = CryptoJS.enc.Utf8.parse(this.secretKey);
    const iv = CryptoJS.enc.Hex.parse(ivHex);

    const decrypted = CryptoJS.AES.decrypt(cipherText, key, {
      iv: iv,
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7
    });

    return decrypted.toString(CryptoJS.enc.Utf8);
  }
}
