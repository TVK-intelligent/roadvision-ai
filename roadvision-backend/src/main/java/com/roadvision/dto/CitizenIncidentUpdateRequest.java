package com.roadvision.dto;

import com.roadvision.enums.Category;
import com.roadvision.enums.Severity;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CitizenIncidentUpdateRequest {

    @NotBlank(message = "Tiêu đề phản ánh không được để trống")
    @Size(max = 200, message = "Tiêu đề tối đa 200 ký tự")
    private String title;

    @Size(max = 2000, message = "Mô tả tối đa 2000 ký tự")
    private String description;

    @Size(max = 300, message = "Địa chỉ tối đa 300 ký tự")
    private String address;

    private Category category;

    private Severity severity;
}
