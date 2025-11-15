import 'dart:convert';
import 'package:http/http.dart' as http;

class AdminService {
  static const String baseUrl = "http://localhost:5000/api/admins";// change this

  static Future<Map<String, dynamic>> loginAdmin({
    required String email,
    required String password,
  }) async {
    final url = Uri.parse('$baseUrl/admin/login');
    final response = await http.post(
      url,
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email, 'password': password}),
    );

    return jsonDecode(response.body);
  }

  static Future<Map<String, dynamic>> addDoctor({
    required String token,
    required Map<String, dynamic> doctorData,
    required String imagePath, // local path to the image file
  }) async {
    final url = Uri.parse('$baseUrl/admin/add-doctor');

    var request = http.MultipartRequest('POST', url);
    request.headers['atoken'] = token;

    // Add fields from doctorData
    doctorData.forEach((key, value) {
      if (value is Map || value is List) {
        request.fields[key] = jsonEncode(value);
      } else {
        request.fields[key] = value.toString();
      }
    });

    // Add image file if exists
    if (imagePath.isNotEmpty) {
      request.files.add(await http.MultipartFile.fromPath('image', imagePath));
    }

    final streamedResponse = await request.send();
    final response = await http.Response.fromStream(streamedResponse);

    return jsonDecode(response.body);
  }
}
